const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/index-QCJr0eQh.js","assets/city-minimap-DjNNIexp.js","assets/fountain-DCwjtQtQ.js","assets/index-j5iapTFc.js","assets/modulepreload-polyfill-B5Qt9EMX.js","assets/Gauge-BFuBV5C4.js"])))=>i.map(i=>d[i]);
import"./modulepreload-polyfill-B5Qt9EMX.js";import{t as wt,r as ee,a as te,V as D,P as bt,b as j,c as Y,D as et,L as Pe,d as tt,C as at,S as ot,e as At,f as kt,O as Ne,Z as St,g as Mt,W as Lt,h as zt,i as rt,B as Ct,j as it,N as nt,I as Pt,k as ze,l as Dt,m as Rt,n as Tt,M as Et,o as Ft,p as st,F as Se,q as Bt,s as Nt,u as jt,v as It,w as _t,x as je,_ as lt,U as ct,y as De,z as Ht,A as Ie,E as Vt,R as Ut,G as Ot,H as Wt,J as Gt,Q as $t,K as Kt,T as _e,X as qt,Y as Yt,$ as Zt,a0 as Xt}from"./city-minimap-DjNNIexp.js";import{G as Qt}from"./Gauge-BFuBV5C4.js";const Jt={"pickup-crew":"truck",coupe:"sport",saloon:"touring",crossover:"compact"};function ea(e){return{...e.engine,profile:Jt[e.type]}}function ta(e,t,{userAgent:o,maxTouchPoints:n,coarse:i,continuing:a=!1}){const r=/Macintosh/i.test(o)&&!/(?:Chrome|Chromium|Firefox|Edg)\//i.test(o),s=/iPhone|iPod|iPad/i.test(o)||r&&(n>1||i),c=e.crashed||e.contextLosses>0;if((c||a)&&e.recommended==="mobile"&&e.tier!=="mobile"&&(e.tier="mobile",e.settings=wt("mobile",t.mobile),e.lighter=!0),e.tier!=="mobile"||e.recommended!=="mobile"&&!c)return;const l=e.settings,h=s||c||a;l.engine.maxPixelRatio=1,Object.assign(l.atl,{compact:!0,regional:h,retry:c,pbrSize:256,treeHero:!1}),Object.assign(l.world,{streamRadius:360,streamSpawn:300}),h&&l.world.trafficHd&&Object.assign(l.world.trafficHd,{midCount:5,midRadius:32}),c&&(l.world.trafficHd=!1,l.shadows.singleMapSize=512,l.world.streamRadius=300,l.world.streamSpawn=240)}const E={c:[.031,.039,.047],rough:.42,metal:.44},dt={c:[.84,.93,1],rough:.1,metal:.24,lamp:1,cc:1},ae={c:[.006,.6,.51],rough:.31,metal:.17,cc:1},q={c:[.006,.026,.049],rough:.05,metal:.35,cc:1},V={c:[.43,.455,.48],rough:.34,metal:.78,cc:.16,tex:14,ts:6},$={c:[.29,.32,.35],rough:.46,metal:.69},Ce={c:[.19,.002,.004],rough:.16,metal:.23,cc:1,lamp:2.38},ft={c:[.014,.003,.006],rough:.13,metal:.19,cc:.8},me={c:[.93,.038,.009],rough:.19,metal:.14,cc:.78,lamp:2};function Q(e,t,o,n,i){for(const a of[-1,1])for(let r=1;r<o.length;r++){const[s,c]=o[r-1],[l,h]=o[r],v=n/(2*Math.hypot(l-s,h-c)),x=(h-c)*v,f=(s-l)*v;e.quad([a*(s-x),c-f,t],[a*(s+x),c+f,t],[a*(l+x),h+f,t],[a*(l-x),h-f,t],i,[0,0,1])}}function ve(e,t,o,n,i,a){a!=="far"&&(Q(e,t+.008,o,.069,ft),Q(e,t+.011,o,.046,Ce),Q(e,t+.013,o,.021,me),Q(e,t+.009,n,.023,$),a==="hd"&&(Q(e,t+.012,n,.009,D.chrome),Q(e,t+.014,i,.011,me)))}const aa={electric:!0,L:4.76,W:1.88,H:1.44,WB:2.92,ohF:.84,track:1.615,wheelR:.352,wheelW:.238,rim:"dark",panorama:!0,top:[[0,.63],[.014,.72],[.055,.79],[.16,.88],[.282,.967],[.387,1.265],[.466,1.404],[.54,1.44],[.64,1.405],[.73,1.32],[.88,1.078],[.967,1.015],[1,.9]],zones:{cowl:.282,roofF:.455,roofR:.66,deck:.9},side:[[.297,.538],[.553,.763],[.776,.826]],seams:[.285,.546,.782],belt:[.925,1.022],roofW:.78};function oa(e,t,o){const n=t.L/2,i=o==="far";if(e.box(0,.847,n+.004,1.412,.061,.015,ft),e.box(0,.848,n+.015,.88,.017,.01,me),!i){ve(e,n+.01,[[.432,.848],[.729,.845],[.821,.783],[.735,.713],[.585,.719]],[[.438,.77],[.624,.765]],[[.49,.8],[.698,.799],[.757,.773]],o),e.box(0,.894,n-.041,1.266,.021,.12,E,{pitch:-.036}),e.box(0,.335,n+.042,1.36,.074,.035,E);for(const a of[-1,1])if(e.box(a*.66,.36,n-.013,.18,.025,.033,D.tail),o==="hd")for(const r of[.29,.49])e.box(a*r,.303,n+.043,.019,.082,.089,E,{pitch:-.18})}}const ra={L:4.82,W:1.935,H:1.66,Hc:2.04,WB:2.95,ohF:.847,wheelR:.362,track:1.65,electric:!0,roofRails:!1,top:[[0,.72],[.012,.83],[.085,.92],[.21,.99],[.25,1.046],[.355,1.405],[.437,1.62],[.55,1.66],[.728,1.635],[.854,1.537],[.968,1.195],[1,1.04]],zones:{cowl:.249,roofF:.42,roofR:.82,deck:.97},side:[[.269,.517],[.531,.749],[.77,.88]],seams:[.259,.524,.757]};function ia(e,t,o){const n=o==="far",i=o==="hd",a=t.L/2,r=(s,c,l,h,v,x,f)=>e.tube([[s,c,l],[s,c+h,l]],v,f,x,{caps:!0});e.box(0,1.655,.16,1.28,.078,.585,D.white),r(0,1.67,.16,.12,.288,D.white,n?8:16),r(0,1.786,.16,.18,.224,q,i?24:12),r(0,1.967,.16,.066,.228,D.white,i?24:12),e.box(0,.565,a+.055,1.33,.024,.009,ae),ve(e,a,[[.474,.953],[.819,.953],[.84,.92],[.825,.845],[.524,.845]],[[.382,.886],[.563,.886]],[[.603,.9],[.776,.9]],o),n||(e.box(0,1.012,a+.004,.961,.035,.012,E),e.box(0,1.012,a+.014,.253,.021,.012,ae),e.box(0,.698,a+.012,1.23,.041,.036,E),e.box(0,.709,a+.03,.97,.011,.009,V)),i&&(r(0,1.797,.16,.018,.226,ae,24),r(0,1.879,.16,.014,.226,E,24));for(const s of[-1,1]){const c=s*.598;if(e.box(c,1.743,.055,.175,.133,.39,D.white),e.box(c,1.75,-.148,.146,.095,.036,q),e.box(s*.968,.61,.072,.011,.062,1.84,ae),!n){for(const l of[-1,1]){const h=s*.954;if(e.box(h,.989,l*1.53,.109,.21,.291,D.white),e.box(s*1.013,1.014,l*1.53,.025,.098,.238,q),i)for(const v of[-.053,.053])e.tube([[s*1.02,1.03,l*1.53+v],[s*1.032,1.03,l*1.53+v]],.034,12,D.rimDark,{caps:!0})}e.box(s*.295,.77,-a,.175,.036,.022,ae);for(const l of[-1,1])e.box(c,1.729,.131+l*.258,.099,.044,.026,q);i&&e.box(s*.46,.83,a-.009,.196,.029,.026,D.tail)}}}const na={L:5.66,W:2.05,H:1.835,WB:3.57,ohF:1.035,wheelR:.42,wheelW:.283,track:1.75,rim:"dark",electric:!0};function sa(e,t,o){const n=e.uv;e.box(0,.518,t+o*.05,.353,.191,.024,D.trimGloss),e.uv=([i,a],r)=>r===8?[o*i/.305+.5,(a-.518)/.152+.5,0]:null,e.box(0,.518,t+o*.068,.305,.152,.006,{...D.plate,tex:8,ts:1}),e.uv=n}function la(e,t,o){const n=D.seam,i=[0,0,1];e.box(0,.874,t+.007,1.828,.494,.015,n);const a=(l,h,v)=>[l,h,t+v],r=.897,s=.768,c=(l,h)=>a(l,h,.024);e.quad(c(-s,.715),c(s,.715),c(r,1.1),c(-r,1.1),V,i);for(const l of[-1,1])if(e.quad(a(l*r,.647,.016),c(l*s,.715),c(l*r,1.1),a(l*r,1.1,.016),V,[l*.085,-.032,.996]),e.box(l*.926,.889,t+.012,.041,.475,.012,E),e.box(l*.933,.901,t+.021,.012,.385,.008,$),e.box(l*.743,.665,t+.038,.205,.018,.086,E),e.box(l*.723,.538,t+.045,.273,.074,.024,D.trimGloss),e.box(l*.723,.538,t+.06,.198,.024,.013,me),!!o){for(const h of[.352,.576,.898])e.tube([[l*h,.505,t+.04],[l*h,.505,t+.049]],.016,8,D.black,{caps:!0});for(let h=0;h<5;h++)e.box(l*(.663+.033*h),.677,t+.043,.016,.006,.06,$);e.box(l*.832,1.048,t+.027,.045,.061,.018,D.trimGloss)}if(e.quad(a(-r,.647,.016),a(r,.647,.016),c(s,.715),c(-s,.715),V,[0,-.117,.993]),e.box(0,1.022,t+.039,.356,.055,.034,D.trimGloss),e.box(0,1.028,t+.058,.27,.009,.008,$),e.box(0,1.013,t+.062,.049,.029,.009,q),e.box(0,.372,t+.005,.211,.073,.113,E),e.box(0,.372,t+.066,.094,.046,.012,D.black),!!o){for(let l=0;l<3;l++)e.box(.58+l*.052,.815,t+.03,.029,.066,.009,l===0?E:$,{roll:-.49});e.box(0,.625,t+.027,1.598,.015,.039,$)}}function ca(e,t,o){const n=o==="far",i=o==="hd",a=-t.L/2,r=-a,s=a+t.ohF,c=s+t.WB,l=(p,d)=>{const m=Math.hypot(p,d);return[0,p/m,d/m]},h=p=>p<=-.34?1.015+(p-a)*.82/2.49:1.835-(p+.34)*.56/3.17,v=p=>.976+(p-a)*.049,x=p=>1.016-Math.max(0,-p-2)*.092-Math.max(0,p-2.39)*.065,f=p=>x(p)-.037-(h(p)-v(p))*.198;function u(p,d,m){const y=(w,b)=>[b*f(w),h(w),w];e.quad(y(p,-1),y(p,1),y(d,1),y(d,-1),m,l(d-p,h(p)-h(d)))}u(a,-2,V),u(-2,-1.93,E),u(-1.93,-.34,q),u(-.34,.963,D.trimGloss),u(.963,1.02,V),u(1.02,2.39,E),u(2.39,r,E),e.box(0,.54,0,1.57,.345,t.L-.044,D.under),e.box(0,.76,0,1.51,.379,t.L-.014,D.liner);const g=[a,-2,-1.93,-1.68,-.34,-.178,-.109,.963,1.02,2.39,r];for(const p of[-1,1]){const d=[p,0,0],m=[p*.981,.194,0];for(let b=1;b<g.length;b++){const A=g[b-1],k=g[b],S=(P,B)=>{const z=B/(h(P)-v(P));return[p*(x(P)*(1-z)+f(P)*z),v(P)+B,P]},L=P=>S(P,h(P)-v(P)),M=P=>S(P,0),R=b===4||b===5||b===7,C=b===3||b===6;e.quad(M(A),M(k),L(k),L(A),R?q:C?D.trimGloss:V,m),!n&&R&&(e.tube([L(A),L(k)],.022,5,V),e.tube([M(A),M(k)],.018,5,E))}const y=b=>{const A=Math.min(Math.abs(b-s),Math.abs(b-c));return A>=.552?.456:A>.31?.496+(.552-A)*1.86:.946},w=[a,-2.48,2.39,r];for(const b of[s,c])for(const A of[-.552,-.31,.31,.552])w.push(b+A);w.sort((b,A)=>b-A);for(let b=1;b<w.length;b++){const A=w[b-1],k=w[b],S=M=>[p*(x(M)-.026),y(M),M],L=M=>[p*x(M),v(M),M];e.quad(S(A),S(k),L(k),L(A),V,d),e.quad(S(A),S(k),[p*.766,y(k),k],[p*.766,y(A),A],D.liner,[0,-1,0])}for(const b of[s,c]){const A=(S,L)=>[p*(x(S)+.008),L,S],k=[[-.593,.428],[-.52,.75],[-.314,.976],[.315,.976],[.516,.74],[.59,.428]];for(let S=1;S<k.length;S++){const[L,M]=k[S-1],[R,C]=k[S],P=(B,z)=>A(b+B*.846,z-(z-.42)*.15);e.quad(A(b+L,M),A(b+R,C),P(R,C),P(L,M),E,d)}}e.box(p*.975,.44,0,.112,.109,2.428,E);for(const b of[s,c])e.box(p*.747,.691,b,.081,.54,1.095,D.liner);if(!n){for(const b of[-1.165,-.136,1.064])e.tube([[p*.995,.494,b],[p*1.019,v(b)-.005,b]],.006,4,D.seam);for(const b of[-.315,.876])e.box(p*1.016,v(b)-.076,b,.014,.031,.158,E);e.box(p*1.078,1.152,-1.168,.211,.115,.113,E,{yaw:p*.28}),e.box(p*1.086,1.152,-1.104,.149,.075,.013,D.chrome,{yaw:p*.28}),e.box(p*.884,.795,a-.012,.072,.052,.027,D.amber),e.box(p*.942,1.107,r+.015,.064,.123,.034,D.amber),e.tube([[p*1.018,1.107,-.115],[p*1.018,1.217,2.38]],.006,5,$)}}if(i)for(let p=0;p<19;p++){const d=1.073+p*.091;e.box(0,h(d)+.003,d,1.788,.009,.013,D.rimDark,{pitch:.177})}for(const p of[-1,1]){const d=r*p,m=h(d);if(e.box(0,(.475+m)*.5,d-p*.055,2*x(d)-.048,m-.475,.114,V),e.box(0,.512,d-p*.027,2*x(d)-.018,.22,.136,E),e.box(0,m-.085,d+p*.011,2*x(d)-.049,.107,.018,D.black),e.box(0,m-.072,d+p*.024,2*x(d)-.084,.047,.016,p<0?dt:D.tail),!n)if(sa(e,d,p),p>0)la(e,d,i);else for(const y of[-1,1])e.box(y*.723,.538,d-.047,.245,.047,.015,D.head)}}const da={L:4.87,WB:2.855,W:1.85,H:1.455,roofW:.744,top:[[0,.665],[.022,.754],[.076,.805],[.25,.905],[.315,.963],[.428,1.328],[.494,1.441],[.596,1.455],[.679,1.427],[.755,1.271],[.856,1.019],[.971,.976],[1,.856]],zones:{cowl:.315,roofF:.46,roofR:.697,deck:.856}},fa={L:4.03,W:1.739,H:1.504,WB:2.551,track:1.498,ohF:.827,wheelR:.307,top:[[0,.648],[.025,.786],[.148,.867],[.273,.976],[.44,1.426],[.561,1.504],[.807,1.472],[.903,1.392],[.979,1.16],[1,.972]],zones:{cowl:.273,roofF:.44,roofR:.895,deck:.979},side:[[.304,.578],[.584,.853]],seams:[.284,.581,.859]};function He(e,t,o){const n=t.L/2;if(t.L<4.4){if(e.box(0,1.427,1.717,1.305,.049,.249,E,{pitch:.12}),ve(e,n,[[.389,.931],[.685,.938],[.736,.913],[.729,.826],[.53,.824]],[[.38,.875],[.536,.875]],[[.55,.883],[.684,.884]],o),o!=="far"){e.box(0,.973,n-.01,.944,.041,.041,E),e.box(0,.955,n+.019,.22,.021,.018,$),e.box(0,.671,n+.059,1.254,.049,.027,E);for(const a of[-1,1])e.box(a*.639,.552,n+.039,.137,.032,.021,Ce)}}else if(e.box(0,.829,n+.004,.924,.026,.017,V),ve(e,n,[[.186,.799],[.625,.783],[.792,.794],[.697,.691],[.615,.684]],[[.424,.715],[.572,.716]],[[.4,.752],[.63,.745]],o),o!=="far")for(const a of[-1,1])e.box(.66*a,.405,n+.036,.193,.022,.025,Ce),e.box(.64*a,.433,-n-.021,.184,.048,.032,E),e.box(.64*a,.433,-n-.038,.116,.022,.01,dt)}const pa={"arc-ev":.12,"fold-ev":.043,"orbit-cab":.062,"kiri-sedan":.136,"nori-hatch":.085};let Ve=!1;function ua(){Ve||(ee("arc-ev","sedan",aa,oa),ee("fold-ev","pickup",na,ca,!0),ee("orbit-cab","suv",ra,ia),ee("kiri-sedan","sedan",da,He),ee("nori-hatch","hatchback",fa,He),te("arc-ev",{amax:2.45}),te("fold-ev",{amax:2.18}),te("orbit-cab",{amax:1.74,pal:"white"}),te("kiri-sedan",{amax:2.06}),te("nori-hatch",{amax:1.96}),Ve=!0)}const ce=e=>e-Math.floor(e),F=Math.fround,ge=e=>e*e*(3-2*e),xe=e=>Math.max(0,Math.min(1,e)),J=(e,t,o)=>e+(t-e)*o;function de(e,t){const o=ce(F(e*F(.1031))),n=ce(F(t*F(.0973))),i=ce(F(e*F(.1099))),a=F(F(F(o*F(n+F(33.33)))+F(n*F(i+F(33.33))))+F(i*F(o+F(33.33))));return ce(F(F(F(o+a)+F(n+a))*F(i+a)))}function Me(e,t){const o=Math.floor(e),n=Math.floor(t),i=ge(e-o),a=ge(t-n);return J(J(de(o,n),de(o+1,n),i),J(de(o,n+1),de(o+1,n+1),i),a)}function ha(e,t,o){if(o<=0)return 0;const n=.8*e+.6*t,i=-.6*e+.8*t,a=.34*Me(n*.137,i*.137)+.36*Me(e*.54,t*.54)+.19*Me(n*1.32,i*1.32)+.055,r=.561+.41*(1-o);return o*(.085+.915*ge(xe((a-r+.114)/.204)))}function ma(){const t=new Uint8Array(65536).fill(255);let o=173;const n=()=>((o=Math.imul(1664525,o)+1013904223|0)>>>0)/4294967296;for(let a=0;a<128;a++)for(let r=0;r<128;r++){const s=(r+.5)/64-1,c=(a+.5)/64-1;t[4*(a*128+r)+3]=44*xe(1-s*s-c*c)**2*(.56+.44*n())}for(let a=0;a<184;a++){const r=64+(n()+n()-1)*53,s=9+n()*98,c=1.5+n()**2*29,l=(64-r)*.004+(n()-.5)*.22,h=72+182*n(),v=.62+n()*1.13;for(let x=Math.ceil(s);x<s+c&&x<126;x++){const f=r+l*(x-s),u=(x-s)/c;for(let g=Math.floor(f-2);g<f+2;g++){if(g<2||g>=126)continue;const p=4*(g*128+x)+3,d=xe(1-Math.abs(g-f)/v)*4*u*(1-u);t[p]=Math.max(t[p],Math.round(h*d))}}}const i=new et(t,128,128);return i.name="Atlanta · mist",i.generateMipmaps=i.needsUpdate=!0,i.magFilter=Pe,i.minFilter=tt,i}const W=8;function va(){const e=Array.from({length:2*W},()=>new Y(0,0,0,-1)),t=new j,o=new Y(1,1,-1,-1);function n(){for(const r of e)r.w=-1;o.set(1,1,-1,-1)}function i(r){for(let s=r+W-1;s>r;s--)e[s].copy(e[s-1])}function a(r,s,c,l){for(const u of e)u.w>=0&&(u.w+=l,u.w>=1.65&&(u.w=-1));for(const u of r){if(u.z<=0)continue;const g=u.x<0?0:W,p=e[g],d=e[g+1];if(!u.contact||u.tag!=="asphalt"||c<1.3){p.w>=0&&(i(g),p.w=-1);continue}t.set(u.x,u.y,u.z).applyMatrix4(s);const m=t.x-d.x,y=t.z-d.z;(p.w<0||d.w<0||m*m+y*y>1.21)&&i(g),p.set(t.x,t.y,t.z,0)}let h=1e6,v=1e6,x=-1e6,f=-1e6;for(const u of e)u.w>=0&&(h=Math.min(h,u.x),v=Math.min(v,u.z),x=Math.max(x,u.x),f=Math.max(f,u.z));o.set(h-.66,v-.66,x+.66,f+.66)}return{points:e,bounds:o,update:a,clear:n,get active(){return o.x<=o.z}}}function ga({world:e,scene:t,desk:o},n){const i=va(),a=ma(),r=new bt({max:o?460:208,map:a,name:"Atlanta · tire spray",blending:"normal",streak:.016,gravity:9.81,drag:2.1,fadeIn:.018,spin:0});t.add(r.mesh);const s=new j,c=new j,l=new j,h=Array.from({length:4},()=>new j),v=new Float32Array(4);let x,f=71;const u=()=>((f=Math.imul(1664525,f)+1013904223|0)>>>0)/4294967296;function g(){x=null,i.clear(),v.fill(0),r.clear()}function p(d,m){const y=m?.root,w=m?.vc;if(!y?.visible||!w?.wheels||!n.value){g();return}const b=s.distanceToSquared(y.position);s.copy(y.position),y.updateWorldMatrix(!0,!1);const A=y.matrixWorld;if(x!==m||b>100){g(),x=m;for(const[z,T]of w.wheels.entries())h[z].set(T.x,T.y,T.z).applyMatrix4(A);return}if(!(d>0))return;i.update(w.wheels,A,w.speed,d);const k=w.speed,S=ge(xe((k-4)/18)),L=w.velocity,{atmo:M,offset:R}=e,C=1-M.darkness,P=Math.max(0,(M.sunDir.x*L.x+M.sunDir.z*L.z)/Math.max(k,.1)),B=.056+C*(.37+P**4*.94);l.setFromMatrixColumn(A,0);for(let z=0;z<w.wheels.length;z++){const T=w.wheels[z],N=h[z];c.set(T.x,T.y+.045,T.z).applyMatrix4(A);const _=N.distanceTo(c);if(S>0&&_>0&&_<9&&T.contact&&T.tag==="asphalt"){const ne=ha(c.x+R.x,c.z+R.z,n.value),se=(o?13:6)*(.32+.68*ne)*S,Re=T.z>0,xt=Re?(1-C)*(.052+.16*(m.visual?.lamps.brake||0)):0,ye=v[z]+_*se;for(let we=1;we<=ye&&r.count<r.max;we++){const X=(we-v[z])/(_*se),be=u()<.52,Ae=.25+u()*.43,le=Math.sign(T.x)*(.52+2.49*u())*(.48+.52*S),Te=(.49+u()*2.4)*(.49+.51*S),ke=.68+.56*u(),yt=Math.sqrt(ne)*(.39+.61*S)*(Re?1:.61),Ee=L.x*Ae+l.x*le,Fe=L.y*Ae+Te,Be=L.z*Ae+l.z*le;r.spawn(J(N.x,c.x,X)+l.x*le*.054-Ee*d*X,J(N.y,c.y,X)+.054*u()-Fe*d*X,J(N.z,c.z,X)+l.z*le*.054-Be*d*X,Ee,Fe,Be,(.135+.065*Te)*ke,(be?.086:.2)*ke,(be?.3:1.12)*ke,(be?.55:.21)*yt,B*.94+xt,B*.96,B,B*.76,B*.8,B*.9)}v[z]=ye-Math.floor(ye)}else v[z]=0;N.copy(c)}if(r.count){r.update(d);const z=r.aVel.array;for(let T=0;T<r.count*3;T+=3)z[T]-=L.x,z[T+1]-=L.y,z[T+2]-=L.z}}return{update:p,reset:g,drops:r,tracks:i,dispose(){t.remove(r.mesh),r.dispose(),a.dispose()}}}const xa=`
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
`,ya=`
uniform vec4 uAtlTracks;
uniform vec4 uAtlMarks[${2*W}];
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
`,wa=`
vec3 atlLocal = cameraPosition - vViewPosition * mat3(viewMatrix);
vec2 atlMap = atlLocal.xz + uAtlOrigin.xz;
vec2 atlP = mat2(.8, -.6, .6, .8) * atlMap;
float atlPatch = atlRainNoise(atlP * .137) * .34 + atlRainNoise(atlMap * .54) * .36
  + atlRainNoise(atlP * 1.32) * .19 + atlRainNoise(atlMap * 4.15) * .11;
float atlDry = 1. - uAtlFilm;
float atlDamp = 0., atlPool = 0., atlSeal = 0.;
float atlContact=0.;
`,ba=`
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
      vec4 a=uAtlMarks[side*${W}];
      for(int j=1;j<${W};j++) {
        vec4 b=uAtlMarks[side*${W}+j];
        if(a.w>=0. && b.w>=0.) {
          vec2 dir=b.xz-a.xz;
          float t=clamp(dot(atlLocal.xz-a.xz,dir)/max(.0001,dot(dir,dir)),0.,1.);
          vec4 q=mix(a,b,t);
          vec3 r=atlLocal-q.xyz;
          float wet=(1.-smoothstep(.09,1.62,q.w))*(1.-smoothstep(.12,.39,abs(r.y)));
          wet*=1.-smoothstep(float(${W}-3),float(${W}-1),float(j-1)+t);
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
`,Aa=`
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
`,ka=`
// Shallow water keeps the large slope and fills the fine grain first.
// Keep the normal used by the reflection pass in step with the color pass.
normal = normalize(mix(normal,nonPerturbedNormal,atlSeal));
#ifdef ENGINE_GBUFFER
  engineGbRoughness = roughnessFactor;
  engineGbN = normal;
#endif
`,Sa=`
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
`,Ma=`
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
`;function Ue(e,t,o){const n=e.onBeforeCompile,i=e.customProgramCacheKey.bind(e);e.onBeforeCompile=function(a,r){n.call(this,a,r),Object.assign(a.uniforms,t);const s="#include <metalnessmap_fragment>",c="#include <emissivemap_fragment>";if(!a.fragmentShader.includes(s)||!a.fragmentShader.includes(c))throw Error("Missing Atlanta pavement shader stage");if(a.fragmentShader=a.fragmentShader.replace("#include <common>",`#include <common>
`+xa).replace(s,wa+(o?ba:Aa)+`
`+s).replace(c,ka+`
`+c+`
`+(o?Sa:"")),o){const l="#include <lights_pars_begin>",h="#include <aomap_fragment>";if(!a.fragmentShader.includes(l)||!a.fragmentShader.includes(h))throw Error("Missing Atlanta road light stage");a.fragmentShader=a.fragmentShader.replace(l,l+`
`+ya).replace(h,h+`
`+Ma)}},e.customProgramCacheKey=()=>i()+(o?"|atl-road-film":"|atl-paver-film"),e.needsUpdate=!0}const fe={damp:.82,wet:1,dry:0};function La({world:e,shell:t,params:o},n,i){const a=[new Y,new Y],r=new Y(0,0,0,0),s=new j,c={uAtlOrigin:{value:new j(e.offset.x,0,e.offset.z)},uAtlFilm:n.uniforms.uAtlRain,uAtlRear:{value:a},uAtlCar:{value:r},uAtlAxis:{value:s},uAtlStreetView:n.uniforms.uAtlView,uAtlMarks:{value:i.points},uAtlTracks:{value:i.bounds}};Ue(e.mat.road,c,!0),c.uAtlFilm.value=fe.damp,e.mat.walk&&Ue(e.mat.walk,c,!1),t.addSelect("pavement","Road surface",[["damp","Drying"],["wet","After rain"],["dry","Dry"]]);const l=v=>{c.uAtlFilm.value=fe[v]??fe.damp,c.uAtlFilm.value||i.clear()};t.settings.on("pavement",l);const h=o.get("surface");if(Object.hasOwn(fe,h)){l(h);const v=t.rows.querySelector("#ui-shell-pavement");v.value=h,v.addEventListener("change",()=>l(v.value),{once:!0})}return{uniforms:c,update(v){if(!v?.root.visible||!v.visual){r.z=a[0].w=a[1].w=0;return}const{root:x,spec:f,visual:u}=v;x.updateWorldMatrix(!0,!1);const g=x.matrixWorld.elements;r.set(g[12],g[14],f.width*.5,f.length*.5),s.set(g[8],g[10],g[13]);const p=(.1+e.atmo.darkness*.18)*(.78+u.lamps.brake*2.28);for(let d=0;d<2;d++)a[d].set((d?1:-1)*(f.width*.5-.2),.78,f.length*.5,1).applyMatrix4(x.matrixWorld),a[d].w=p}}}const Oe={"pickup-crew":["ATL 404","FULTON","4x4",[0,.656,1.25,.626]],"v8-coupe":["V8  285","DEKALB","GT 8",[.957,.536,.798,.591]],saloon:["GA  400","FULTON","T6",[.991,.508,.766,.571]],crossover:["OAK 85","DEKALB","AWD",[1.054,.527,.774,.599]]};function pt(e,t,o){e.textAlign="center";function n(a,r,s,c,l){e.save(),e.font="900 "+r+"px Arial, sans-serif",e.translate(192,c),e.scale(s/Math.max(1,e.measureText(a).width),1),e.fillStyle="#fff",e.fillText(a,0,1.8),e.fillStyle=l,e.fillText(a,0,0),e.restore()}e.fillStyle="#171a1f",e.fillRect(0,0,384,192);const i=e.createLinearGradient(0,0,0,192);for(const[a,r]of[[0,"#849497"],[.18,"#f4fafc"],[.56,"#fffff8"],[1,"#c8c8ac"]])i.addColorStop(a,r);e.fillStyle=i,e.beginPath(),e.roundRect(7,6,370,180,12),e.fill(),e.strokeStyle="#9ca49a",e.lineWidth=2,e.stroke(),e.fillStyle="#f5b77c",e.beginPath(),e.arc(192,99,34,0,Math.PI*2),e.fill(),e.fillStyle="#56825a",e.beginPath(),e.ellipse(207,62,21,6,-.52,0,Math.PI*2),e.fill();for(const a of[54,330])for(const r of[25,168])e.fillStyle="#27373c",e.fillRect(a-9,r-4,18,10),e.fillStyle="#d3d2c5",e.fillRect(a-5,r-4,10,8);e.fillStyle="#e48642",e.fillRect(308,149,42,28),n("GEORGIA",30,164,35,"#653924"),n(o,23,122,177,"#294a33"),n(t,129,325,139,"#0b1723")}function za(e){const t=document.createElement("canvas"),o=e?128:64;t.width=t.height=o*4;const n=t.getContext("2d"),i=["FULTON","DEKALB","COBB","GWINNETT"],a=["APA","BTR","CWF","DKL","ELM","FHN","GTP","HAL","INS","JCT","KGN","LMR","MRY","NXT","OAK","PNR"];for(let s=0;s<32;s++)n.save(),n.translate(s%4*o,Math.floor(s/4)*o/2),n.scale(o/384,o/384),pt(n,a[s%16]+" "+(100+(141+s*223)%899),i[(s*3+Math.floor(s/7))%4]),n.restore();const r=new at(t);return r.name="Atlanta · fleet plates",r.colorSpace=ot,r.anisotropy=2,r}function ut(e,t){return`vec2 panelWidth=vec2(dFdx(vObjPos.x),dFdy(vObjPos.x));
if(vehId==8.){
  ${t?`float id=floor(vAtlVehicle.w+.5);
  vec2 scale=vec2(.25,.125);
  vec2 cell=vec2(mod(id,4.),7.-floor(id*.25));`:`vec2 scale=vec2(1.,.5);
  vec2 cell=vec2(0.,1.);`}
  vec2 horizontal=vec2(vehGx.x,vehGy.x);
  float wide=step(.17*dot(horizontal,horizontal),dot(panelWidth,panelWidth));
  vec2 fit=vec2(1.+.89*wide,1.);
  vec2 uv=(vTexP.xy-.5)*fit+.5;
  vec2 st=(cell+clamp(uv,vec2(.01),vec2(.99)))*scale;
  vec3 ink=textureGrad(${t?"uAtlTrafficTag":"uAtlTag"},st,vehGx*scale*fit,vehGy*scale*fit).rgb;
  diffuseColor.rgb=mix(${t?".69":".65"}*ink,vec3(.012,.015,.019),smoothstep(.489,.509,abs(uv.x-.5)));
  ${t?"":"vehT.a=.38+.19*ink.b;"}
} else { ${e} }`}function Ca(){const e=document.createElement("canvas");e.width=384,e.height=384;const t=e.getContext("2d"),o=new at(e);o.name="Atlanta · vehicle tag",o.colorSpace=ot,o.anisotropy=4;function n(i){const[a,r,s,c]=Oe[i]||Oe["pickup-crew"];t.clearRect(0,0,384,384),pt(t,a,r),t.fillStyle="#fff",t.font="bold 56px Arial, sans-serif";for(let l=0;l<6;l++)t.fillText("TORVAL"[l],42+l*60,260);return t.save(),t.transform(1,0,-.2,1,55,256),t.fillStyle="#d51e12",t.fillRect(32,48,24,58),t.fillStyle="#fc7828",t.fillRect(64,48,12,58),t.font="900 80px Arial, sans-serif",t.fillStyle="#fff",t.fillText(s,180,105),t.restore(),o.needsUpdate=!0,c}return{map:o,write:n}}function Pa(e){const t=e?.pools?.material;if(!t||t.userData.atlDipped)return;t.userData.atlDipped=!0,t.blending=At,t.blendSrc=kt,t.blendDst=Ne,t.blendSrcAlpha=St,t.blendDstAlpha=Ne,t.fragmentShader=`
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
    }`,t.needsUpdate=!0;const o=e.beams?.material;o&&(o.vertexShader=o.vertexShader.replace("varying float vT;","varying float vT, vHeight;").replace("vT = clamp","vHeight=position.y; vT = clamp"),o.fragmentShader=`
    uniform float uK;
    varying float vT, vHeight;
    varying vec3 vN,vV;
    void main(){
      float core=abs(dot(normalize(vN),normalize(vV)));
      float cutoff=1.-smoothstep(.003,.042,(vHeight-.035)/max(.3,15.*vT));
      float fade=smoothstep(0.,.042,vT)*(1.-vT)*(1.-vT);
      gl_FragColor=vec4(vec3(1.,.963,.893)*uK*cutoff*fade*(.14+.42*core),1.);
    }`,o.needsUpdate=!0)}const Da=`
uniform sampler2D uAtlView;
uniform sampler2D uAtlBlock;
uniform sampler2D uAtlTrafficTag;
uniform vec2 uAtlCentre;
uniform vec3 uAtlEye, uAtlSunDir;
uniform float uAtlNight;
varying vec4 vAtlVehicle;
`,Ra=`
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
`,Ta=`
if(aLamp>1.5 && aLamp<2.5){
  bool stopOnly=position.y>1.07 && abs(position.x)<.34;
  float cell=pow(max(0.,1.-2.*abs(aLamp-2.)),1.25);
  float guide=smoothstep(.42,.8,color.r);
  float marker=mix(.32,.70,guide)+uDark*mix(.21,.37,guide);
  marker*=mix(.34,1.,smoothstep(.34,.52,position.y));
  float bulb=(stopOnly?0.:marker)+aBrake*(1.52+.53*uDark);
  vLampE=vec3(1.,.015,.006)*cell*bulb;
}
`;function Ea(e,t,o){if(Pa(e),!e?.materialHD&&!e?.parkedMatHD)return;const{materialHD:n,glassHD:i,parkedMatHD:a,parkedGlassHD:r}=e;if((n||a).userData.atlTraffic)return;const s=za(o);for(const c of[n,i,a,r]){if(!c||c.userData.atlTraffic)continue;c.userData.atlTraffic=!0;const l=c.onBeforeCompile,h=c.customProgramCacheKey.bind(c),v=c===i||c===r,x=c===n||c===i;c.onBeforeCompile=function(f,u){l.call(this,f,u),f.uniforms.uAtlTrafficTag={value:s};for(const m of["uAtlView","uAtlBlock","uAtlCentre","uAtlEye","uAtlSunDir","uAtlNight"])f.uniforms[m]=t[m];const g="#include <aomap_fragment>",p="vObjPos = position;",d="diffuseColor.rgb *= vehT.rgb * 4.0;";if(!f.fragmentShader.includes(g)||!f.vertexShader.includes(p)||!f.fragmentShader.includes(d))throw Error("Missing traffic surface");f.vertexShader=f.vertexShader.replace("#include <common>",`#include <common>
varying vec4 vAtlVehicle;`).replace(p,p+`
// Do not index by draw order. Each car keeps its paint as it changes level.
float plateId=mod(floor(dot(tintC,vec3(1295.,367.,1783.))),32.);
float pane=(aSurf.x<.065 && aSurf.y<.78 && aLamp<.5) ? 1. : 0.;
vAtlVehicle=vec4(instanceMatrix[2].xz,(aLamp>.5 && aLamp<3.5) ? -1. : pane,plateId);
`+(x?Ta:"")),f.fragmentShader=f.fragmentShader.replace("#include <common>",`#include <common>
`+Da+(v?`#define ATL_GLASS
`:"")).replace(d,ut(d,!0)).replace(g,g+Ra)},c.customProgramCacheKey=()=>h()+"|atl-traffic-coat",c.needsUpdate=!0}return s}const We=512,Ge=768,$e=16,ht=`
vec4 atlasPoint(vec3 p) {
  vec3 v=p-cameraPosition;
  float d=max(.001,length(v));
  float w=max(.001,d+v.y);
  return vec4(v.xz*.886,(min(1.,d/100.)-1.)*w,w);
}
`,Fa=ht+`
varying vec3 vP, vN, vTone;
void main() {
  vP = (instanceMatrix*vec4(position,1.)).xyz;
  vN = normalize(mat3(instanceMatrix)*normal);
  vTone = instanceColor;
  gl_Position = atlasPoint(vP);
}
`,Ba=`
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
`,Na=ht+`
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
`,ja=`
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
`;function Ia(e,t,o){const n=e.farBuildings?.meshes||[],i=new Ct(1,1,1,4,3,4).translate(0,.5,0),a=[];for(const l of i.index.array)i.attributes.normal.getY(l)===0&&a.push(l);i.setIndex(a);const r=new it({uniforms:o,vertexShader:Fa,fragmentShader:Ba,blending:nt}),s=new Pt(i,r,We);s.instanceMatrix.setUsage(ze),s.setColorAt(0,new rt),s.instanceColor.setUsage(ze),s.frustumCulled=!1,t.add(s);function c(l){let h=0;const v=s.instanceMatrix,x=s.instanceColor;for(const f of n){const u=f.boundingSphere;if(u&&u.center.distanceToSquared(l)>(u.radius+180)**2)continue;const g=f.userData.full||f.instanceMatrix.array,p=f.instanceColor.array;for(let d=0,m=0;d<g.length&&h<We;d+=16,m+=3)(g[d+12]-l.x)**2+(g[d+14]-l.z)**2>33856||(v.array.set(g.subarray(d,d+16),h*16),x.setXYZ(h,p[m],p[m+1],p[m+2]),h++)}s.count=h,v.needsUpdate=x.needsUpdate=!0}return{mesh:s,select:c}}function _a(e,t,o){const n=[];if(e.group.traverse(f=>{f.name==="veg-impostors"&&f.material?.userData.impostor&&n.push(f)}),!n.length)return null;const i=n[0].material,a=new Dt,r=new Rt(2,2,3,3);a.setIndex(r.index),a.setAttribute("position",r.attributes.position),a.setAttribute("uv",r.attributes.uv);const s=()=>new Ft(new Float32Array(4*Ge),4).setUsage(ze),c=s(),l=s();a.setAttribute("iPos",c),a.setAttribute("iScl",l);const h=new it({uniforms:{...o,...i.userData.impostor,uLeaves:{value:i.map}},vertexShader:Na,fragmentShader:ja,side:Tt,blending:nt}),v=new Et(a,h);v.frustumCulled=!1,t.add(v);function x(f){let u=0;for(const g of n){const p=g.geometry,d=p.boundingSphere;if(g.frustumCulled&&d&&d.center.distanceToSquared(f)>(d.radius+110)**2)continue;const m=p.attributes.iPos.array,y=p.attributes.iScl.array;for(let w=0;w<m.length&&u<Ge;w+=4)(m[w]-f.x)**2+(m[w+2]-f.z)**2>11025||(c.setXYZW(u,m[w],m[w+1],m[w+2],m[w+3]),l.setXYZW(u,y[w],y[w+1],y[w+2],y[w+3]),u++)}a.instanceCount=u,c.needsUpdate=l.needsUpdate=!0}return{mesh:v,select:x}}function Ha({world:e,renderer:t,desk:o}){const n=new Mt,i=o?512:192,a=new Lt(i,i,{generateMipmaps:!1,minFilter:Pe});a.texture.name="Atlanta · local reflections";const r=new zt,s={uNight:{value:0},uSun:{value:e.atmo.sunDir}},c=[Ia(e,n,s),_a(e,n,s)].filter(Boolean),l=new j(1e6,0,0),h=l.clone(),v=new rt;let x=-1;const f={calls:0,triangles:0};return{items:c,stats:f,texture:a.texture,update(u){if(f.calls=f.triangles=0,l.distanceToSquared(u)<.0025&&x===e.atmo.version)return;if(h.distanceToSquared(u)>$e*$e){h.copy(u);for(const k of c)k.select(u)}const g=t.autoClear,p=t.getClearAlpha(),d=t.getRenderTarget(),m=t.getActiveCubeFace(),y=t.getActiveMipmapLevel(),w=t.info.render,b=w.calls,A=w.triangles;t.getClearColor(v);try{t.autoClear=!0,t.setClearColor(0,0),s.uNight.value=e.atmo.darkness,r.position.copy(u),t.setRenderTarget(a),t.render(n,r),f.calls=w.calls-b,f.triangles=w.triangles-A,(f.calls>0||!c.some(({mesh:k})=>(k.isInstancedMesh?k.count:k.geometry.instanceCount)>0))&&(l.copy(u),x=e.atmo.version)}finally{t.setRenderTarget(d,m,y),t.setClearColor(v,p),t.autoClear=g}},dispose(){a.dispose();for(const{mesh:u}of c)u.dispose?.(),u.geometry.dispose(),u.material.dispose()}}}const mt=`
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
`;function Ke(e,t,o){if(!e||e.userData.atlClear)return;e.userData.atlClear=!0;const n=e.onBeforeCompile,i=e.customProgramCacheKey.bind(e);e.onBeforeCompile=function(a,r){n.call(this,a,r),Object.assign(a.uniforms,t);const s="#include <aomap_fragment>";if(!a.fragmentShader.includes(s))throw Error("Missing Atlanta clear coat stage");a.vertexShader=a.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
if (abs(aLamp-2.) < .5) {
  bool stopLamp = position.y>1.07 && abs(position.x)<.34;
  float diode=pow(max(0.,1.-2.*abs(aLamp-2.)),1.25);
  float run = stopLamp ? 0. : (1.33 + uDark*.16);
  vLampE = vec3(1.,.010,.004)*diode*(run+aBrake*(2.25+.22*uDark));
}`);const c="diffuseColor.rgb *= vehT.rgb * 4.0;";if(!a.fragmentShader.includes(c))throw Error("Missing Atlanta vehicle atlas");a.fragmentShader=a.fragmentShader.replace("#include <common>",`#include <common>
`+mt).replace(c,ut(c,!1)).replace(s,s+`
{
  vec3 toCamera=normalize(vViewPosition)*mat3(viewMatrix);
  vec3 panel=normal*mat3(viewMatrix);
  vec3 p=cameraPosition-vViewPosition*mat3(viewMatrix);
  float varnish=${o?"clamp(vSurf.z,0.,1.)":"vPaint"};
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
  vec3 n=normalize(panel+bend*varnish*${o?".52":"1."}+.35*(uAtlAcross*drops.x+uAtlBack*drops.y));
  float incidence=clamp(dot(toCamera,n),0.,1.);
  vec3 outRay=reflect(-toCamera,n);
  vec4 cover=textureLod(uAtlBlock,.5+(p.xz-uAtlCentre)/256.,5.65);
  float shelter=min(1.,cover.r*1.4+cover.g*.76);
  vec4 finish=atlFinish(p,outRay,incidence,${o?"1.":"0."},shelter);
  float shade=clamp(.57+.66*finish.a+.19*shelter,0.,.995);
  reflectedLight.indirectDiffuse *= vec3(1.-.39*shelter)*(1.-.38*varnish);
  reflectedLight.directDiffuse *= 1.-.18*varnish;
  reflectedLight.indirectSpecular *= 1.-shade*varnish;
#ifdef USE_CLEARCOAT
  clearcoatSpecularIndirect *= 1.-shade*varnish;
#endif
  reflectedLight.indirectSpecular += varnish*finish.rgb;
  reflectedLight.indirectSpecular += vec3(.36,.42,.48)*max(0.,drops.y-.24*drops.x)*(1.-.93*uAtlNight);
  ${o?`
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
`)},e.customProgramCacheKey=()=>i()+"|atl-local-reflection",e.needsUpdate=!0}function Va(e,t){const o=e.onBeforeCompile,n=e.customProgramCacheKey.bind(e);e.onBeforeCompile=function(i,a){o.call(this,i,a),Object.assign(i.uniforms,t);const r="#include <aomap_fragment>";if(!i.fragmentShader.includes(r))throw Error("Missing Atlanta wheel lighting stage");i.fragmentShader=i.fragmentShader.replace("#include <common>",`#include <common>
`+mt).replace(r,r+`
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
`)},e.customProgramCacheKey=()=>n()+"|atl-wheel",e.needsUpdate=!0}function Ua(e,t){const{world:o,desk:n}=e,i=Ha(e),a=Ca(),r=o.atmo,s=Array.from({length:4},()=>new Y),c=o.props?.lampHeads||[],l=new Float32Array(s.length),h=[],v=new j(1e6,0,0);function x(){if(v.distanceToSquared(u)>256){v.copy(u),h.length=0;for(const d of c)(d[0]-u.x)**2+(d[2]-u.z)**2<2916&&h.push(d)}l.fill(1444);for(const d of s)d.w=0;for(const d of h){const m=(d[0]-u.x)**2+(d[2]-u.z)**2;if(m>=l[3])continue;let y=3;for(;y>0&&l[y-1]>m;)l[y]=l[y-1],s[y].copy(s[y-1]),y--;l[y]=m,s[y].set(d[0],d[1],d[2],(d[3]??1)*(1-m/1444))}}const f={uAtlBlock:t.uniforms.uAtlBlock,uAtlCentre:t.uniforms.uAtlCentre,uAtlBack:{value:new j},uAtlAcross:{value:new j},uAtlHead:{value:s},uAtlView:{value:i.texture},uAtlBlur:{value:n?1.14:.92},uAtlNight:{value:0},uAtlSunDir:{value:r.sunDir},uAtlEye:{value:new j},uAtlTag:{value:a.map},uAtlTrim:{value:new Y},uAtlRain:{value:0}},u=f.uAtlEye.value,g=Ea(o.traffic,f,n);let p;return{uniforms:f,probe:i,trafficPlates:g,update(d){f.uAtlNight.value=r.darkness,d?.visual&&(d!==p&&(p=d,f.uAtlTrim.value.fromArray(a.write(p.def.id)),Ke(p.visual.materials.body,f,!1),Ke(p.visual.materials.glass,f,!0),Va(p.visual.materials.plain,f)),p.root.visible&&(f.uAtlBack.value.set(0,0,1).applyQuaternion(p.root.quaternion),f.uAtlAcross.value.set(1,0,0).applyQuaternion(p.root.quaternion),u.copy(p.root.position),u.y+=1.12,x(),i.update(u)))},dispose(){i.dispose(),a.map.dispose(),g?.dispose()}}}const H=512,O=2,Le=H/(2*O),pe=32,qe=22,Oa=(e,t,o)=>Math.min(o,Math.max(t,e));function Wa(){const e=new Uint8Array(H*H*4),t=new st(1e6,1e6),o=[];function n(i,a,r){if(Math.abs(a-t.x)<qe&&Math.abs(r-t.y)<qe)return!1;t.set(Math.round(a/pe)*pe,Math.round(r/pe)*pe);const s=t.x-Le,c=t.y-Le;i.query(t.x,t.y,Le*Math.SQRT2+14,o),e.fill(0);for(const l of o){const{kind:h,minX:v,maxX:x,minZ:f,maxZ:u,minY:g,maxY:p}=l;if(h===1&&p>1&&g<3){const d=Math.round(255*p/(p+12)),m=Math.max(0,Math.round((v-s)*O)),y=Math.min(H,Math.round((x-s)*O)),w=Math.max(0,Math.round((f-c)*O)),b=Math.min(H,Math.round((u-c)*O));for(let A=w;A<b;A++)for(let k=4*(A*H+m),S=k+(y-m)*4;k<S;k+=4)e[k]<d&&(e[k]=d),e[k+2]=255}else if((h===2||h===3)&&g<1.5){const d=h===2,m=((v+x)*.5-s)*O-.5,y=((f+u)*.5-c)*O-.5,w=d?Oa((x-v)*8.5,2.4,7.8):1.15,b=(w*O)**2,A=Math.ceil(w*O),k=1/((d?1.85:1.15)*O)**2,S=Math.max(0,Math.ceil(m-A)),L=Math.min(H-1,Math.floor(m+A)),M=Math.max(0,Math.ceil(y-A)),R=Math.min(H-1,Math.floor(y+A));for(let C=M;C<=R;C++)for(let P=S;P<=L;P++){const B=(P-m)**2+(C-y)**2;if(B>=b)continue;const z=4*(C*H+P),T=Math.max(0,1-B*k);if(e[z+2]=Math.max(e[z+2],Math.round(T*T*(d?237:194))),!d)continue;const N=1-B/b;e[z+1]=Math.max(e[z+1],Math.round(255*N*(2-N)));const _=p+w*(.62+.81*Math.sqrt(N));e[z+3]=Math.max(e[z+3],Math.min(255,Math.round(_*8)))}}}return o.length=0,!0}return{data:e,centre:t,update:n}}const Ga=`
uniform sampler2D uAtlBlock;
uniform vec2 uAtlCentre;
uniform vec3 uAtlKey;
vec2 atlCoord(vec2 p) { return .5 + (p-uAtlCentre)/256.; }
`,$a=`
{
  vec3 pos = cameraPosition - vViewPosition * mat3(viewMatrix);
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
`;function Ye(e,t,o){if(!e||e.userData.atlBlock)return;e.userData.atlBlock=!0;const n=e.onBeforeCompile,i=e.customProgramCacheKey.bind(e);e.onBeforeCompile=function(a,r){n.call(this,a,r);const s="#include <lights_fragment_end>";if(!a.fragmentShader.includes(s))throw Error("Missing Atlanta indirect light stage");Object.assign(a.uniforms,t),a.fragmentShader=a.fragmentShader.replace("#include <common>",`#include <common>
`+Ga).replace(s,s+$a)},o&&(e.defines.ATL_TREE_SHADE=1),e.customProgramCacheKey=()=>i()+"|atl-street",e.needsUpdate=!0}function Ka(e){const{world:t,camera:o,S:n}=e,i=Wa(),a=new et(i.data,H,H);a.name="Atlanta · sky visibility",a.generateMipmaps=!0,a.magFilter=Pe,a.minFilter=tt;const r={uAtlBlock:{value:a},uAtlCentre:{value:i.centre},uAtlKey:{value:t.atmo.sunDir}};for(const s of["road","ground","grass","walk","concrete","facade","facadeWin"])Ye(t.mat[s],r,!n.atl.treeShadows);return Ye(t.mat.facadeSet?.relief,r,!n.atl.treeShadows),{uniforms:r,update(){const{x:s,z:c}=o.position;i.update(t.colliders,s,c)&&(a.needsUpdate=!0)},dispose(){a.dispose()}}}const qa=[Se.RIBBON,Se.VERTICAL,Se.OFFICE_MODERN].map(e=>{const[t,o,n,i]=Bt[e][0];return`if (layer==${e}.) {
    office=true;
    vec2 span=vec2(${(o-t).toFixed(4)},${(i-n).toFixed(4)});
    local=(local-vec2(${t.toFixed(4)},${n.toFixed(4)}))/span;
    roomPixel/=span;
  }`}).join(" else "),Ya=`
{
  bool curtain = fMode == 7;
  vec2 bay = vFuv * vec2(curtain ? .5 : 1.,1.);
  vec2 size = max(fwidth(bay),vec2(.0001));
  float limit = max(size.x,size.y);
  bool retail = fMode == 0 && vFuv.y < 1. && vInfo.y >= 7.5 && vInfo.y < 8.5;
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
        ${qa}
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
`;function Za(e){if(e)for(const t of[e.facade,e.windows,e.relief]){if(!t||t.userData.atlGlass)continue;t.userData.atlGlass=!0;const o=t.onBeforeCompile,n=t.customProgramCacheKey.bind(t);t.onBeforeCompile=function(i,a){o.call(this,i,a);const r="diffuseColor.rgb *= fCol;";if(!i.fragmentShader.includes(r))throw Error("Missing Atlanta facade finish stage");i.fragmentShader=i.fragmentShader.replace(r,(t.userData.atlBlock?`#define ATL_WINDOW_FIELD
`:"")+Ya+r)},t.customProgramCacheKey=()=>n()+"|atl-glass",t.needsUpdate=!0}}const Xa={BASE_URL:"/web-engine/atlanta-full/",DEV:!1,MODE:"production",PROD:!0,SSR:!1},K=`${Xa&&"/web-engine/atlanta-full/"||"/"}atlanta/`,Qa=18.3,Ja=()=>!0,eo={freeway:"concrete",cut:{at:[1155.5,650]},rail:!0,wear:!0,markings:"atlanta"},to={oldProb:()=>.3,victorianProb:e=>e>950?.4:.02,storeProb:{prewar:.8,other:.5,curtain:.4}},I=e=>`${Math.round(e[0])},${Math.round(e[1])}`,ue=(e,t)=>{const o=Math.hypot(t[0]-e[0],t[1]-e[1])||1;return[(t[0]-e[0])/o,(t[1]-e[1])/o,o]};function ao(e){const t=e.roads,o=t.filter(f=>f.c==="motorway"&&f.o&&!f.b),n=new Set(t.map(f=>I(f.p[0]))),i=new Set(t.map(f=>I(f.p[f.p.length-1])));let a=0;for(const f of o){const u=f.p[f.p.length-1],g=ue(f.p[f.p.length-2],u);if(n.has(I(u)))continue;let p=null,d=200;for(const m of o){const y=m.p[0],w=ue(u,y),b=ue(y,m.p[1]);i.has(I(y))||w[2]>=d||g[0]*w[0]+g[1]*w[1]<.9||b[0]*w[0]+b[1]*w[1]<.9||(p=y,d=w[2])}p&&(t.push({p:[[...u],[...p]],c:"motorway",n:f.n,o:1,l:f.l}),i.add(I(p)),n.add(I(u)),a++)}const r=[];for(const f of t)if(/^(motorway|trunk)/.test(f.c)&&!f.b){const u=je(f).hw+7;for(let g=0;g<f.p.length-1;g++)r.push([f.p[g],f.p[g+1],u])}const s=(f,u)=>r.every(([g,p,d])=>{const m=p[0]-g[0],y=p[1]-g[1],w=Math.max(0,Math.min(1,((f-g[0])*m+(u-g[1])*y)/(m*m+y*y||1)));return Math.hypot(f-g[0]-m*w,u-g[1]-y*w)>d});let c=977;const l=()=>(c=c*16807%2147483647,c/2147483647),h=new Map;for(const f of t)for(const u of f.p)h.set(I(u),(h.get(I(u))||0)+1);const v=e.trees||(e.trees=[]),x=v.length;for(const f of t){if(f.b||!f.p||f.p.length<2)continue;const u=je(f),g=f.c==="motorway";if(!g&&(u.minor||u.sidewalk<2.5))continue;const p=g?13:9;for(let d=0;d<f.p.length-1;d++){const m=f.p[d],y=f.p[d+1],[w,b,A]=ue(m,y),k=(h.get(I(m))||0)>1?12:0,S=(h.get(I(y))||0)>1?12:0;for(let L=k+l()*p;L<A-S;L+=p*(.8+.4*l()))for(const M of[-1,1]){const R=g?u.hw+7+l()*9:u.hw+1,C=+(m[0]+w*L-b*R*M).toFixed(1),P=+(m[1]+b*L+w*R*M).toFixed(1);g?(!f.o||M>0)&&s(C,P)&&v.push([C,P,"wood"]):v.push([C,P])}}}{for(const m of t)m.b&&m.c==="motorway"&&["1077,313","1122,341"].includes(I(m.p[0]))&&(m.keepDeck=!0);const f=t.find(m=>m.c==="motorway"&&I(m.p[0])==="1117,305"),u=f?.p.findIndex(([m,y])=>y<235);if(u>0&&u<f.p.length-1){const m=f.x||[],y=f.p[u-1],w=f.p[u];f.p[u]=[(y[0]+w[0])/2,(y[1]+w[1])/2],t.push({...f,sharedRamp:!0,p:[[...f.p[u]],...f.p.slice(u+1)],x:m.filter(b=>b>=u).map(b=>b-u)}),f.p=f.p.slice(0,u+1),f.x=m.filter(b=>b<=u)}const g=e.buildings?.find(m=>m.n==="Atlanta Streetcar Maintenance Facility");if(g?.p.length===4&&I(g.p[0])==="1103,590")for(const[m,y]of[[0,1],[3,2]]){const w=g.p[m],b=g.p[y];g.p[m]=[w[0]+(b[0]-w[0])/4,w[1]+(b[1]-w[1])/4]}const p=new Map([["1077,313",22.5],["1082,349",22.5],["1096,455",23.8],["1099,550",20.8],["1118,713",23.8],["1122,694",23.8]]);for(const m of t){if(m.c!=="motorway"||m.n!=="Downtown Connector")continue;const y=p.get(I(m.p[0]));y&&(m.w=y)}const d=t.find(m=>m.c==="motorway_link"&&I(m.p[0])==="1134,548");d&&(d.destination="Fort Street Northeast")}return console.info(`[atlanta] map: ${a} Connector gaps joined, ${v.length-x} tree points added`),e}const oo=Nt.map(e=>{const t=e.el>=3&&e.el<=18;return{...e,cover:e.cover+(e.el<0?.075:.261),cirrus:e.cirrus*.76,cop:Math.min(1,e.cop*1.16),haze:e.haze*(t?2.93:1.68),mist:e.mist*(t?2.23:e.el<0?1.45:3.57),mie:e.mie*(t?1.32:1),turb:e.turb*(t?1.2:1),hemi:e.hemi*(e.el<0?1.12:.72),env:e.env*(e.el<0?1:.78)}});async function ro({camera:e,S:t,desk:o,lights:n,flag:i=()=>!1,params:a=new URLSearchParams}){const r=new Image;r.src=`${K}trees/leaf-cards.webp`;const[,s]=await Promise.all([r.decode(),o&&!i("nodesign")?fetch(`${K}map/designs.json`).then(l=>l.json()):null]),c=i("nodetails")?null:(await lt(async()=>{const{streetDetails:l}=await import("./index-QCJr0eQh.js");return{streetDetails:l}},__vite__mapDeps([0,1,2]))).streetDetails({desk:o,flag:i,lights:n});return{...c&&{plugins:[c],props:{reserve:c.reserve,looseCell:180}},vegetation:{species:"southeast",leaves:r,hero:t.atl.treeHero,max:t.atl.trees,undergrowth:o,leafTint:{willowOak:[.33,.41,.21,.48],waterOak:[.26,.37,.17,.55],magnolia:[.23,.32,.17,.6],loblolly:[.21,.32,.21,.59],crapeMyrtle:[.35,.4,.2,.37],dogwood:[.37,.46,.23,.38]},...!i("notreecull")&&{view:e},...!i("nolandmarks")&&{keep:(l,h)=>l<256||l>263||h<115||h>144}},atmosphere:{camera:e,shadows:t.shadows,looks:oo,cloudStyle:"lit",lowSunEnv:{intensity:1.46,warm:.42,below:18},twilightKey:!0,maxCasterHeight:t.atl.casterHeight},spawn:{at:a.get("start")==="connector"?{x:942.1,z:18.15,heading:-2.5297}:{x:266.4,z:118.01,heading:3.1253}},buildings:{style:{...to,designs:s,...c&&{storeDressing:c.storeDressing,dressedDeck:c.dressedDeck}}},pbrSize:t.atl.pbrSize,roads:{...eo,relief:!i("norelief"),viaduct:!0},roadside:{dressed:!0},verge:!0,ground:{walk:"atlanta",lawn:!0,lots:!0,worn:!i("noworn"),litter:!i("nolitter")},streaming:{far:!0},...i("light")?{lightVolume:{regions:[`${K}light/peachtree`,`${K}light/connector`],tier:o?"desktop":"mobile"}}:{}}}const io=jt.map(e=>e.el>=0&&e.el<=25?{...e,wb:[e.wb[0]*1.01,e.wb[1],e.wb[2]],aeS:.54,aeMax:2.12,con:.249,sat:e.sat*.83,exp:e.exp*.85,vig:.393,aeK:e.aeK*.9,ao:.93,sh:[-.001,.003,.006],hi:[.028,.014,-.004],bT:e.bT*.92,bS:e.bS*.79}:e.el<0?{...e,wb:[1,1,1.02],sat:1.03,con:.16,bS:e.bS*.9,exp:e.exp*1.06,sh:[-.001,.003,.009],hi:[.018,.005,-.009]}:{...e,con:.218,sat:e.sat*.87,exp:e.exp*.88,ao:.9}),no=()=>({grade:io,ao:{radius:1.49,thickness:1.25,samples:8,maxPixels:51e4},look:{aoLit:.94}});function so(e){const t="float n = rsCloud3( q );",o="cc += uCloudSun * d * ( 1.0 - d )";if(!e.fragmentShader.includes(t)||!e.fragmentShader.includes(o))throw Error("Atlanta sky layer missing");e.fragmentShader=e.fragmentShader.replace(t,t+`
    float dayBank = smoothstep(-.10,.10,vSunDirection.y);
    vec2 slope = direction.xz * (.0052/(dy+.077));
    float crest = rsCloud3(q+slope);
    float above = rsCloud(q+slope*2.1+sdir*1.6);
    float tuft = texture2D(tCloud,q*14.23).b-.5;
    float depth = smoothstep(thr-.11,thr+.29,.56*crest+.44*above);
    n += dayBank*(.091*(depth-.43)+.076*tuft);
  `).replace(o,`
    float lightSide = smoothstep(-.07,.21, n-above+.11*(relief-.5));
    vec3 base = uCloudAmb*vec3(.57,.69,.91) + col*vec3(.09,.12,.16);
    float shadow = dayBank*depth*(1.-.72*lightSide);
    cc = mix(cc,base,.87*shadow);
    cc += dayBank*uCloudSun*lightSide*(.29+.34*fwd)*(.5+.5*relief);
    `+o).replace("1.0 - exp( -t * 0.00004 )","1.0 - exp( -t * .000024 )"),e.needsUpdate=!0}function lo(e){const{world:t,S:o,postfx:n,metro:i}=e;for(const d of[t.atmo.sky,t.atmo.envSky])so(d.material),d.material.uniforms.uCloudScale.value=1/17200,d.material.uniforms.uCloudH.value=1510;const a=(d,m)=>/^veg-/.test(m.name);It(t.group,{wrap:.29,translucency:.48,rim:.46,ambient:.19,tint:[1,.84,.53]},a);const r=new Set;t.group.traverse(d=>{if(!d.isMesh||!a(d.material,d)||!d.material.color||r.has(d.material))return;r.add(d.material),d.material.color.setRGB(.61,.54,.46);const m=d.material,y=m.onBeforeCompile,w=m.customProgramCacheKey.bind(m);m.onBeforeCompile=function(b,A){y.call(this,b,A),b.fragmentShader=b.fragmentShader.replace("diffuseColor *= texture2D( map, vMapUv );",`
        vec4 leaf=texture2D(map,vMapUv,-.72);
        vec3 bright=texture2D(map,vMapUv,1.35).rgb;
        vec3 detail=leaf.rgb+(leaf.rgb-bright)*.43;
        diffuseColor*=vec4(max(leaf.rgb*.46,detail),leaf.a);
      `)},m.customProgramCacheKey=()=>w()+"|atl-leaves",m.needsUpdate=!0}),o.atl.treeShadows||t.group.traverse(d=>{/^veg-/.test(d.name)&&(d.castShadow=!1)});const s=t.mat.ground,c=s.onBeforeCompile;s.onBeforeCompile=(d,m)=>{c.call(s,d,m),d.uniforms.uAtlPark={value:new st(11391-t.offset.x,-2622-t.offset.z)},d.fragmentShader=d.fragmentShader.replace("#include <common>",`#include <common>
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
         gr *= 1.-.23*forest;`)};const l=s.customProgramCacheKey;s.customProgramCacheKey=()=>`${l.call(s)}-atl-green`,s.needsUpdate=!0,t.mat.facadeSet&&_t(t.mat.facadeSet,{dimRooms:.3,shades:.45,grime:1,variety:1}),i?.residenceFinishes(t.mat.facadeSet),Za(t.mat.facadeSet),i?.compactPlots(t);const h=Ka(e),v=Ua(e,h),x=ga(e,v.uniforms.uAtlRain),f=La(e,v,x.tracks),u=t.stats||{};let g=-1;function p(){if(!e.player?.root.visible&&(x.drops.count||x.tracks.active)&&x.reset(),h.update(),f.update(e.player),v.update(e.player),n?.uniforms?.uCA){const A=Math.max(0,Math.min(1,(t.atmo.sunDir.y+.014)*16)),k=A*A*(3-2*A);n.uniforms.uCA.value=.006*(1-k),n.taaPass&&(n.taaPass.sharpen=k*.31)}const d=n?.motionBlurPass;if(d?.enabled&&o.postfx.motionBlur?.strength){const A=Math.min(1,Math.max(0,(e.player.vc.speed-22)/10));d.strength=o.postfx.motionBlur.strength*(.07+.93*A*A*(3-2*A))}if(!n?.volumetric||!o.postfx.volumetric)return;const m=Math.max(0,Math.min(1,(.42-t.atmo.sunDir.y)/.33)),y=m*m*(3-2*m);if(Math.abs(g-y)<.002)return;g=y;const{g:w,density:b}=o.postfx.volumetric;n.set("volumetric.g",.55+(w-.55)*y),n.set("volumetric.density",1+(b-1)*y)}return{beforeRender:p,update:d=>x.update(d,e.player),surface:f,reflection:v,skyLight:h,spray:x,info:()=>`${u.trees??"?"} trees`}}function co(e){const{world:t}=e,o=t.offset,n=(i,a,r,s,c,l)=>h=>{const v=t.getGroundHeight(i-o.x,a-o.z);h.position.set(i-o.x,v+r,a-o.z),h.up.set(0,1,0),h.lookAt(s-o.x,v+l,c-o.z),h.fov=62,h.updateProjectionMatrix(),e.hideCar()};return{poses:{downtown:n(273,-110,1.7,266,300,48),merge:n(1117,199,2.6,990,-20,4),skyline:n(965,-58,2.4,760,-185,30)},after(){e.hud.update(0,e),e.loose&&e.loose.render()}}}const re="#ffb35c",fo=`
.at-street{padding:8px 12px 7px}
.at-street .name{font-size:15px;font-weight:650;letter-spacing:.018em;color:#fff;white-space:nowrap}
.at-street .cross{margin-top:3px;font-size:11px;letter-spacing:.14em;color:#dde3e5;text-transform:uppercase;white-space:nowrap}
.at-street .row{display:flex;align-items:center;gap:8px;margin-top:5px;font-size:11px;letter-spacing:.16em;color:var(--ui-dim)}
.at-compass{display:inline-flex;width:20px;height:20px;border-radius:50%;border:1px solid rgba(255,255,255,.25);position:relative}
.at-compass i{position:absolute;left:50%;top:2px;width:2px;height:7px;margin-left:-1px;background:${re};border-radius:1px;transform-origin:50% 8px}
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
.at-ratio .gear{color:${re};font-size:16px;font-weight:660;min-width:35px;text-align:center;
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
 background:${re};clip-path:polygon(50% 0,100% 100%,50% 76%,0 100%)}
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
`,po=["N","NE","E","SE","S","SW","W","NW"],Ze=e=>(e||"").replace(/ (Northeast|Northwest|Southeast|Southwest)$/,"");function uo(e){const{svgEl:a,polar:r,arcPath:s}=ct,c=e.add(new Qt({width:224,height:201,cx:112,cy:111,radius:92,ticks:40,majorEvery:5,sweep:246,thickness:3.5,glow:"none",tickColor:"#f3f5f7cc",trackColor:"#edf3ff44",color:"#f3f6f4",className:"at-tach"})),l=c.svg;l.setAttribute("aria-hidden","true");for(let u=0;u<=8;u++){const[g,p]=r(112,111,78,-123+246*u/8);a("text",{x:g,y:p+4,"text-anchor":"middle"},l).textContent=String(u)}a("text",{x:112,y:190,"text-anchor":"middle",class:"at-tach-unit"},l).textContent="RPM × 1,000";const h=a("path",{fill:"none",stroke:"#ff5d34","stroke-width":4},l),v=a("path",{d:"M108 2H116L112 27Z",fill:re},l);let x=0,f=-1;return u=>{x!==u.o.redline&&(x=u.o.redline,h.setAttribute("d",s(112,111,96,-123+246*x/8e3,123)));const g=Math.max(0,Math.min(8e3,Math.round(u.rpm/10)*10));g!==f&&(f=g,c.setValue(g/8e3),v.setAttribute("transform","rotate("+(-123+246*g/8e3)+" 112 111)"),e.el.classList.toggle("at-shift",g>.934*x))}}const ho=()=>Wt({accent:re,ok:"#9be07b",warn:"#ffb057"});class mo{constructor(t){const{world:o,input:n,flag:i,metro:a}=t,r=!!(n.touch&&n.touch.visible),{el:s}=ct;De("atlanta-hud",fo),document.body.classList.toggle("at-touch",r);const c=this.layer=new Ht({parent:document.body}),l=new Ie({parent:c,corner:"tl",className:"at-street"});this.name=s("div","name",l.el,"Fort Street"),this.cross=s("div","cross",l.el,"Downtown Atlanta");const h=s("div","row",l.el);this.needle=s("i","",s("span","at-compass",h)),this.dir=s("span","",h,"N"),i("profile")&&(this.fps=s("span","ui-num",h,""));const v=r?150:200,x=a?{paper:"#0c1b22",water:"#0c1b22",land:"#17313b",buildings:"#304852",outline:"#2b4a50",route:"#5ce0cc",parks:"#1f493c",roads:{motorway:"#ebb268",primary:"#c4d5d6"}}:void 0,f=a?o.getMinimapData({buildingRecords:!0}):void 0;this.minimap=Vt({layer:c,world:o,data:a?.recovery?a.recovery.minimap(f):f,palette:x,corner:r?"tl":"bl",size:v}),a&&(this.travel=a.travelControls(t,this.minimap)),r&&(c.onScale(p=>document.body.style.setProperty("--at-map-width",v*p+"px")),n.touch.get("gas")?.el.classList.add("at-gas"));const u=new Ie({parent:c,corner:"br",className:"at-speed",glass:!1});this.speed=u.add(new Ut({value:"0"}));const g=s("div","at-ratio",u.el);this.gear=s("span","gear ui-num",g,"D1"),s("small","",g,"km/h"),this.revs=r?null:uo(u),s("div","at-credit",c.el,"Map © OpenStreetMap contributors"),this.flash=new Ot({parent:c,className:"at-arrival"}),this._t=1,this._street=null,this._cross=null}update(t,{player:o,street:[n,i],engine:a}){const r=o.vc,s=Math.abs(r.forwardSpeed)*3.6,c=(-r.heading*180/Math.PI+360)%360;this.needle.style.transform=`rotate(${-c}deg)`,this.minimap.update(t,r.position.x,r.position.z,c,s),this.speed.set(String(Math.round(s)));const l=o.gearbox,h=l.gear<0?"R":"D"+l.gear;if(this.gear.textContent!==h&&(this.gear.textContent=h),this.revs?.(l),(this._t+=t)<.25)return;this._t=0,this.dir.textContent=po[Math.round(c/45)%8];const v=Ze(n)||(this.travel?"Atlanta":"Downtown"),x=Ze(i),f=this.travel?.update()||(x&&x!==v?`Near ${x}`:this.travel?.region(v)||"Downtown Atlanta");n!==this._street&&(this._street=n,this.name.textContent=v),f!==this._cross&&(this._cross=f,this.cross.textContent=f),this.fps&&(this.fps.textContent=`${Math.round(a.profiler.frame.fps)} fps`)}}const vt=`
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
`,vo=/^(motorway|trunk|primary|secondary|tertiary)(_link)?$|^(unclassified|residential|living_street|road)$/,go={motorway:.6,trunk:.85,primary:1,secondary:1.08,tertiary:1.17,motorway_link:.98};function Xe(e,t){if(t)return e.find(o=>(o.id||o.name.toLowerCase().replaceAll(" ","-"))===t)}class Io{constructor(t){const o=new Map;this.segments=[];const n=i=>{const a=i.join(",");return o.has(a)||o.set(a,{p:i,arrivals:[],cost:1/0}),o.get(a)};for(const i of t){if(!vo.test(i.c)||i.filler)continue;const a=go[i.c]??1.4;for(let r=1;r<i.p.length;r++){const s=n(i.p[r-1]),c=n(i.p[r]),l=c.p[0]-s.p[0],h=c.p[1]-s.p[1],v=Math.hypot(l,h);if(v<.05)continue;const x={a:s,b:c,x:l/v,z:h/v,length:v,w:a,one:!!i.o,freeway:i.c.startsWith("motorway"),bridge:!!i.b,name:i.n};this.segments.push(x),c.arrivals.push(x),x.one||s.arrivals.push(x)}}this.nodes=[...o.values()]}_near(t,o,n,i){let a,r=1/0;const s=-Math.sin(n),c=-Math.cos(n);for(const l of this.segments){const h=t-l.a.p[0],v=o-l.a.p[1],x=Math.min(l.length,Math.max(0,h*l.x+v*l.z)),f=h-x*l.x,u=v-x*l.z;let g=f*f+u*u;if(g>=r)continue;const p=l.x*s+l.z*c;Number.isFinite(n)&&(g+=24*(1-(l.one?p:Math.abs(p)))),Number.isFinite(i)&&i>3!==l.bridge&&(g+=55),g<r&&(r=g,a={s:l,d:x,p:[t-f,o-u]})}return a}select(t,o=!1){if(this.place===t&&this.streets===o)return;this.place=t,this.streets=o;const n=new Gt,i=(s,c,l,h)=>{c>=s.cost||(s.cost=c,s.next=l,s.via=h,n.push(c,s))};for(const s of this.nodes)s.cost=1/0,s.next=s.via=null;const{s:a,d:r}=this.goal=this._near(t.p[0],t.p[1],t.h);for(i(a.a,r*a.w,null,a),a.one||i(a.b,(a.length-r)*a.w,null,a);n.size;){const s=n.pop();if(!(s.cost<n.lastKey))for(const c of s.arrivals){const l=o&&c.freeway?1e5+c.length:c.length*c.w;i(c.a===s?c.b:c.a,s.cost+l,s,c)}}}from(t,o,n,i){if(!this.goal)return null;const{s:a,d:r,p:s}=this._near(t,o,n,i),c=this.goal,l=[s],h=[];let v=0,x=0;const f=(u,g)=>{const p=l[l.length-1],d=Math.hypot(p[0]-u[0],p[1]-u[1]);d<.01||(l.push(u),g.name&&h.at(-1)!==g.name&&h.push(g.name),v+=d,g.freeway&&(x+=d))};if(a!==c.s||a.one&&r>c.d){let u=!a.one&&a.a.cost+r*a.w<a.b.cost+(a.length-r)*a.w?a.a:a.b;if(!Number.isFinite(u.cost))return null;for(f(u.p,a);u.next;)f(u.next.p,u.via),u=u.next}return f(c.p,c.s),{path:l,distance:v,names:h,freeway:x}}}const xo=`<svg viewBox="0 0 145 36" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">
  <path d="M1 34h10v-7h6v-4h7v11h4V18h4v-4h5v4h3v15h4V23h9v10h4V15h2l4-8 4 8h2v18h5V20h7v14h3V14l3-3V7l3-3 3 3v4l3 3v19h4v-9h8v9h4V17h9v17h3v-7h8v7h12M63 7V1M90 4V0"/>
  <path stroke="none" fill="currentColor" d="M46 20a18 18 0 0 1 12-13l-3 6h-1v7zm24-7-3-6a18 18 0 0 1 11 10h-7v-4z"/>
</svg>`,yo={"pickup-crew":["M3 12h22V4l4-2h23l13 10 17 1 5 4v8H2z","M29 5h11v7H29zm14 0h8l10 7H43z"],crossover:["M4 13 7 5l14-2h26l14 8 19 3 6 5v6H3z","M11 7l11-1h8v6H9zm22-1h12l11 6H33z"],saloon:["M4 13l14-3 12-6h20l14 8 15 2 7 5v6H2z","M24 11l7-5h9v6H24zm19-5h6l11 6H43z"],"v8-coupe":["M3 14l12-2 17-6 17-.5 15 7L81 16l6 5v4H2z","M23 12l11-4h5v4zm19-4h7l10 5-17-.5z"]};function wo(e){const[t,o]=yo[e];return`<svg viewBox="0 0 90 34" aria-hidden="true" fill="currentColor">
    <path fill-rule="evenodd" d="${t}${o}"/><path stroke="#151d23" opacity=".54" d="M6 16h60l14 2M30 23h29"/>
    ${[19,68].map(n=>`<circle cx="${n}" cy="24" r="8.5" fill="#10181e"/><circle cx="${n}" cy="24" r="5.7" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="${n}" cy="24" r="2.4"/>`).join("")}
  </svg>`}function bo({shell:e,params:t,world:o,setHour:n}){const i=t.get("time")??t.get("t"),a=e.startCard.querySelector("#ui-shell-time-start"),r=e.pauseCard.querySelector("#ui-shell-time"),s=e.pauseCard.querySelector('label[for="ui-shell-time"]');for(const f of[a,r])f.querySelector('option[value="city"]').textContent="Atlanta evening";if(i===null)return;const c=Math.round(o.atmo.hours*60)%1440,l=(Math.floor(c/60)%12||12)+":"+String(c%60).padStart(2,"0")+(c>=720?" PM":" AM"),h=s.textContent;if([...a.options].find(f=>f.value===i))a.value=i;else{const f=new Option(l,"",!1,!0);f.hidden=!0,a.append(f)}r.value!==i&&(s.textContent="Saved time");function x(f){a.removeEventListener("change",x,!0),r.removeEventListener("change",x,!0),s.textContent=h,a.querySelector('option[value=""]')?.remove();const u=f.target.value;u===e.settings.get("time")&&(n(u),a.value=u)}a.addEventListener("change",x,!0),r.addEventListener("change",x,!0)}function gt(e){e.insertAdjacentHTML("beforebegin",'<div class="at-skyline">'+xo+"</div>"),e.insertAdjacentHTML("beforeend","<span>Drive</span>")}function Ao({shell:e},t){const o=e.loading;!o?.titleEl||o.el.classList.contains("at-loading")||(De("atlanta-arrival",vt),o.el.style.setProperty("--sky",`url("${t}jackson.webp")`),o.el.classList.add("at-loading"),gt(o.titleEl),history.state?.atlantaDrive&&o.titleEl.setAttribute("aria-label","Atlanta Drive · Loading the next area"),o.el.insertAdjacentHTML("beforeend","<footer>Jackson Street Bridge <span>© OpenStreetMap contributors</span></footer>"))}function ko({shell:e,hud:t,cars:o,params:n,world:i,street:a}){const r=e.startCard;De("atlanta-arrival",vt),document.body.classList.add("at-title"),r.classList.add("at-arrival-card"),t.layer.el.classList.add("at-instruments"),gt(r.querySelector("h1"));const s=r.querySelector(".ui-shell-sub"),c=Xe(i.starts,n.get("start")),l=Xe(i.starts,n.get("to")),h=c?.name||a[0]?.replace(/ (Northeast|Northwest|Southeast|Southwest)$/,"")||(n.get("start")==="northeast"?"Northeast Expressway":"Peachtree Street");s.textContent=l&&l!==c?h+" → "+l.name:h,s.insertAdjacentHTML("afterbegin",'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg>');const v=r.querySelector(".city-cars");for(const p of v.children)p.insertAdjacentHTML("afterbegin",wo(p.dataset.car)),p.title=p.querySelector("span").textContent,p.setAttribute("aria-label",p.querySelector("b").textContent);const x=document.createElement("p");x.className="at-car-note",x.setAttribute("aria-live","polite"),v.after(x);const f=e.settings.on("car",p=>{x.textContent=o.find(d=>d.id===p)?.blurb||""});e.onStart(f),v.addEventListener("keydown",p=>{const d=[...v.children],m=d.indexOf(p.target);if(m<0)return;const y={ArrowLeft:-1,ArrowRight:1,ArrowUp:-1,ArrowDown:1,Space:0,Enter:0,NumpadEnter:0}[p.code];if(y===void 0)return;p.preventDefault(),p.stopPropagation();const w=d[(m+y+d.length)%d.length];w.focus({preventScroll:!0}),w.click()});const u=e.startButton;u.insertAdjacentHTML("beforeend",'<svg viewBox="0 0 22 18" stroke="currentColor" stroke-width="2" fill="none" aria-hidden="true"><path d="M1 9h18m-7-7 7 7-7 7"/></svg>');const g=document.createElement("div");g.className="at-go",r.append(g),g.append(u,r.querySelector(".ui-shell-snd")),r.append(r.querySelector(".ui-shell-help")),u.focus({preventScroll:!0})}function So(e,t){const{shell:o,camera:n,dress:i,postfx:a}=e;if(o.state!=="title"||e.params.has("bench"))return;bo(e),ko(e);const r=new j,s=new $t,c=new Kt(0,0,0,"YXZ");let l=0,h=!1,v=0,x;const f=i.update;a?.history?.reset(),o.onStart(()=>{document.body.classList.remove("at-title"),h=!0,t&&(i.update=f,a?.history?.reset())}),i.update=u=>{if(f(u),h){if(v+=u,v>=.68){i.update=f;return}}else l+=u;const{root:g,spec:p,vc:d}=e.player;x!==g&&(x=g,a?.history?.reset());const m=t?0:Math.sin(.17*l),y=n.aspect,w=y<1,b=d.heading-.41+.063*m,A=p.length*1.45+.71+.18*m,k=.58+p.height*.67,S=w?Math.min(1.12,.446/y):Math.max(.259,Math.min(.5,.655/y)),L=w?0:Math.atan(.376*S*y),M=-Math.atan2(k-p.height*.52,A)+Math.atan((w?-.441:.114)*S);r.set(Math.sin(b)*A,k,Math.cos(b)*A).add(g.position),s.setFromEuler(c.set(M,b+L,0));const R=v/.68,C=1-R*R*(3-2*R);n.position.lerp(r,C),n.quaternion.slerp(s,C),n.fov+=(2*Math.atan(S)*180/Math.PI-n.fov)*C,n.updateProjectionMatrix(),n.updateMatrixWorld()}}const G=[.008,.009,.011,.62,.04,0,0,0],U=[.032,.037,.041,.34,.51,.15,0,0],Z=[.235,.255,.27,.26,.83,.35,0,0],ie=[.014,.017,.022,.25,.32,.74,0,0],Mo=[.12,.002,.002,.27,.24,.85,0,2.42],Lo=[.33,.003,.002,.19,.16,.91,0,2.06];function zo(e){const t=[],o=[],n=[],i=[],a=[],r=[],s=new j,c=new j,l=new j,h=(p,d,m=l.x,y=l.y,w=l.z)=>{t.push(...p),o.push(Math.round(m*127),Math.round(y*127),Math.round(w*127));for(let b=0;b<3;b++)n.push(Math.round(d[b]*65535));for(let b=3;b<7;b++)i.push(Math.round(d[b]*255));a.push(0,0,0,d[7])};function v(p,d,m,y,w){if(s.set(m[0]-d[0],m[1]-d[1],m[2]-d[2]),c.set(y[0]-d[0],y[1]-d[1],y[2]-d[2]),l.crossVectors(s,c),l.lengthSq()<1e-20)return;l.normalize();const b=t.length/3;h(d,p),h(m,p),h(y,p),r.push(b,b+1,b+2),w&&(h(w,p),r.push(b,b+2,b+3))}function x(p,d){const m=d.length-1,y=d[0].length;for(let A=1;A<d.length;A++){const k=d[A-1],S=d[A];for(let L=0;L<y;L++){const M=(L+1)%y;v(p,k[L],k[M],S[M],S[L])}}const w=d[0],b=d[m];for(let A=1;A<y-1;A++)v(p,w[0],w[A+1],w[A]),v(p,b[0],b[A],b[A+1])}function f(p,d,m,y,w,b,A,k=.003,S=0,L=0){const M=Math.min(k,b*.42,A*.42),R=b*.5,C=A*.5,P=[[-R,-C+M],[-R+M,-C],[R-M,-C],[R,-C+M],[R,C-M],[R-M,C],[-R+M,C],[-R,C-M]],B=Math.max(Math.abs(S),Math.abs(L)),z=B>.04?10:B>.01?6:B>0?4:1,T=[];for(let N=0;N<=z;N++){const _=2*N/z-1;T.push(P.map(([ne,se])=>[d+_*w*.5,m+ne-S*_*_,y+se-L*_*_]))}x(p,T)}function u(p,d,m,y,w){const A=(S,L,M)=>[p+y*S*Math.cos(M),d+w*S*Math.sin(M),m+L],k=[[.97,-.115],[1,-.009],[.992,-.003],[.96,0],[.881,0],[.848,-.004],[.82,-.014],[.77,-.048]];for(let S=1;S<k.length;S++){const[L,M]=k[S-1],[R,C]=k[S],P=S===1?U:S<=5?Z:G,B=t.length/3;for(let z=0;z<=36;z++){const T=z*Math.PI*2/36;l.set((C-M)*Math.cos(T)/y,(C-M)*Math.sin(T)/w,L-R).normalize(),h(A(L,M,T),P),h(A(R,C,T),P);const N=B+z*2;z&&r.push(N-2,N,N+1,N-2,N+1,N-1)}}for(let S=0;S<36;S++)v(G,[p,d,m-.062],A(.77,-.048,Math.PI*2*S/36),A(.77,-.048,Math.PI*2*(S+1)/36))}function g(){const p=e.attributes.position.count,d=p+t.length/3;if(!r.length)return;const m=d>65535?Uint32Array:Uint16Array,y=new m(e.index.count+r.length);y.set(e.index.array);for(let w=0;w<r.length;w++)y[e.index.count+w]=p+r[w];for(const[w,b]of Object.entries({position:t,normal:o,color:n,aSurf4:i,aUvT:a})){const A=e.attributes[w],k=new A.array.constructor(d*A.itemSize);k.set(A.array),k.set(b,A.array.length),e.setAttribute(w,new _e(k,A.itemSize,A.normalized))}e.setIndex(new _e(y,1)),e.userData.tris=y.length/3,e.computeBoundingBox(),e.computeBoundingSphere()}return{face:v,beam:f,sweep:x,ferrule:u,finish:g}}function Co({beam:e,sweep:t,ferrule:o}){for(const i of[-1,1]){const a=i*.552;e(G,a,1.092,2.252,.095,.026,.187,.009),t(U,[-.026,.026].map(r=>[[a+r,1.085,2.176],[a+r,1.168,2.237],[a+r,1.173,2.307],[a+r,1.081,2.335]])),e(Z,a,1.15,2.28,.064,.009,.108,.002)}const n=[];for(let i=-14;i<=14;i++){const a=i/14,r=a*a,s=1-.34*r*r,c=a*.819,l=1.187-.033*r-.021*r*r,h=2.281-.048*r-.065*r*r;n.push([[-.016,-.081],[.005,-.103],[.017,-.085],[.027,.061],[.025,.089],[.014,.098],[-.008,.094],[-.023,.025]].map(([v,x])=>[c,l+v*s,h+x*s]))}t(ie,n),e(G,0,1.099,2.378,.46,.039,.049,.01,.004,.004),e(Mo,0,1.101,2.402,.414,.021,.009,.003,.004,.004);for(let i=-9;i<=9;i++)e(Lo,i*.0207,1.101-.003*(i/9)**2,2.407-.003*(i/9)**2,.017,.008,.003,.001);e(G,0,.37,2.31,1.55,.178,.132,.029,-.041,.057),e(ie,0,.45,2.353,1.53,.023,.08,.008,-.031,.065),e(U,0,.451,2.392,.73,.009,.008,.002,.001,.015);for(let i=-2;i<=2;i++)e(U,i*.145,.343,2.355,.012,.144,.103,.004);for(let i=0;i<4;i++)e(U,0,.31+i*.032,2.381,.685,.011,.016,.003,.003,.017);for(const i of[-1,1]){t(G,[-1,-.94,-.81,-.48,.48,.81,.94,1].map(a=>{const r=a*a*a*a,s=i*.49+a*.146;return[[s,.264+.052*r,2.294],[s,.445-.008*r,2.299],[s,.423-.018*r,2.363],[s,.392-.022*r,2.383],[s,.283+.043*r,2.381]]})),o(i*.47,.34,2.411,.094,.068);for(let a=0;a<3;a++)e(U,i*(.733+.008*a),.346+.036*a,2.316,.155,.014,.073,.005)}}function Po({beam:e}){for(const t of[-1,1]){const o=t*.884;e(G,o,1.385,2.19,.073,.026,1.194,.008),e(Z,o,1.399,2.19,.03,.007,1.125,.002);for(const n of[1.85,2.49]){for(const i of[-1,1])e(U,o,1.414,n+i*.072,.041,.055,.031,.008);e(ie,o,1.438,n,.042,.032,.178,.009)}for(let n=0;n<9;n++)e(G,t*(.298+n*.047),.747,2.857,.026,.012,.079,.003)}e(G,0,1.382,2.779,1.667,.026,.093,.009),e(U,0,1.368,2.829,1.657,.018,.021,.006);for(let t=-9;t<=9;t++)e(U,t*.081,1.397,2.781,.049,.008,.063,.003)}function Do({beam:e}){e(ie,0,1.067,2.285,1.401,.032,.101,.01,.017,.108),e(Z,0,1.081,2.319,1.373,.007,.016,.002,.016,.102),e(ie,0,.395,2.311,1.37,.078,.093,.018,.024,.071);for(const t of[-1,1])e(Z,t*.455,.401,2.327,.33,.013,.039,.005)}function Ro({beam:e}){e(U,0,.364,2.247,1.28,.056,.077,.019,-.01,.049),e(Z,0,.353,2.287,1.135,.016,.014,.006,-.006,.032);for(const t of[-1,1])e(U,t*.666,.412,2.253,.184,.047,.087,.016),e(Z,t*.666,.42,2.297,.153,.008,.008,.003)}const To={"v8-coupe":Co,"pickup-crew":Po,saloon:Do,crossover:Ro};function Eo(e){const t=e.visual?.body,o=To[e.def.id];if(!t||!o||t.geometry.userData.atlTrim)return;const n=zo(t.geometry);o(n),n.finish(),t.computeBoundingSphere(),t.geometry.userData.atlTrim=!0}const oe=qt("atlanta-drive"),Fo=new URLSearchParams(location.search).get("car"),Qe={sedan:"saloon",suv:"crossover",pickup:"pickup-crew",hatchback:"nori-hatch"},Je={slope:.78,inner:.605,outer:.675},he=window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;Yt({name:"atlanta-drive",tag:"atlanta",car:oe.cars.find(e=>e.id===Fo)?.id,headlights:{spot:{...Je,intensity:260,decay:1.38},cluster:{...Je,rgb:[324,306,277],near:12},rear:{slope:.93,inner:.52,outer:1.31,running:.12,braking:.68,reach:3.9,setback:.055}},shell:{title:"Atlanta",subtitle:"From Peachtree Street to Stone Mountain.",loading:history.state?.atlantaDrive?"Loading the next area…":"Planting the city in a forest…",controls:[["W S","Drive, brake"],["A D","Steer"],["Space","Handbrake"],["R","Back on the street"]],touchHelp:"Steer on the left. Use GAS, BRK and HB on the right."},theme:ho,quality:{storageKey:"vibe.quality.atlanta",adjust(e){ta(e,this.overrides,{userAgent:navigator.userAgent,maxTouchPoints:navigator.maxTouchPoints,coarse:matchMedia("(pointer: coarse)").matches,continuing:!!history.state?.atlantaDrive})},overrides:{desktop:{engine:{maxPixelRatio:1.5,adaptiveResolution:!0},shadows:{cascades:2,kernel:"fast",farInterval:4},postfx:{ssr:{scale:.48,maxPixels:52e4,steps:23,refine:4,maxDistance:112,thickness:.43,thicknessScale:.001,maxRoughness:.37,edgeFade:.135,jitter:!1,denoise:2.5},motionBlur:he?0:{strength:.61,shutter:1/36,maxBlur:24,samples:8},taa:{stillGamma:2.1,gamma:.82,blend:.905,motionBlend:.6,stableReflections:!0},jitterPattern:[[-7,-1],[1,-5],[5,3],[-3,7],[-5,-3],[3,-7],[7,1],[-1,5]].map(([e,t])=>[e/38,t/38]),volumetric:{scale:.25,maxPixels:15e4,steps:16,maxDistance:126,blend:.81,intensity:.84,g:.74,density:1.85}},lights:{clustered:!1},world:{streamRadius:900,streamSpawn:600,trafficHd:{count:10,radius:50,tris:45e4,midCount:32,midRadius:120,midTris:44e4,parked:Qe},occlusion:!1},atl:{textures:"textures",pbrSize:2048,treeShadows:!0,treeHero:!0,casterHeight:320,trees:16e3}},mobile:{engine:{maxPixelRatio:1.25,adaptiveResolution:!0},shadows:{cascades:1,kernel:"fast",singleMapSize:1024,single:100},lights:{clustered:!1},world:{streamRadius:450,streamSpawn:400,buildingTile:400,heightReach:4,windowShadows:!1,looseShadows:!1,buildingCell:350,farCull:{rails:800,structures:1500,edges:1e3,lenses:700},trafficHd:{count:0,midCount:12,midRadius:45,parked:Qe}},atl:{textures:"textures-512",pbrSize:512,treeShadows:!1,treeHero:!0,casterHeight:160}}}},engine:{far:3200,fov:62},textures:({S:e})=>({base:`/web-engine/atlanta-full/nyc/${e.atl.textures}/`,manifestIds:!0}),map:{url:`${K}map/city.json.gz`,prepare:ao},trimMemory:{dropPlacement:!0},landmarks:`${K}landmarks/`,signs:`${K}signs/`,time:Qa,clock:Ja,world:async e=>{Ao(e,K);const t=ro(e),{metroWorld:o}=await lt(async()=>{const{metroWorld:i}=await import("./index-j5iapTFc.js");return{metroWorld:i}},__vite__mapDeps([3,1,2,4,5]));return(await o(e))(await t)},models:({desk:e})=>e?oe.types:oe.cars.map(t=>t.type),traffic:()=>(ua(),{mix:oe.mix(pa)}),lightSlots:24,postfx:no,dress:lo,cars:()=>oe.cars.map(e=>Xt({...e,engine:ea(e),color:e.id==="pickup-crew"?2709365:e.color})),sound:e=>Zt(e,{surfaces:!0}),rig:{options:{thinKinds:[2,3,"vehicle"],relativeAim:!0,shakeScale:0,feel:he?{surge:0,sway:0,tilt:0,heave:0}:"road",traumaShake:he?{pitch:0,yaw:0,roll:0}:{pitch:.007,yaw:.007,roll:.008}},frameCar(e,t){Eo(t);const{spec:o,game:n}=t,i=Math.max(0,Math.min(1,(o.height-1.38)/.58)),a=n.input.touch?.visible,r=o.length*.5+(a?3.93:3.35)+i*.52;Object.assign(e,{distMin:r,distMax:r+.57+.62*i,heightMin:1.96+.43*i,heightMax:2.29+.46*i,fovMin:a?51:45.5,fovMax:(a?56:51)+5*i,speedForMax:70})}},hud:e=>new mo(e),roadWorks:"Fort Street Northeast",streets:{keep:(e,t)=>!e.b&&!t.minor,decks:!0},messages:{edge:"ROAD ENDS · R TO TURN BACK"},bench:co,ready:e=>{e.metro?.recovery?.ready(),So(e,he),window.__atlanta={...e,...e.dress,atmo:e.world.atmo,quality:e.Q}}});export{K as A,Io as R,Xe as f};
