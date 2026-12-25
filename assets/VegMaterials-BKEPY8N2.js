import{S as ee}from"./three.module-Dt1S_jJM.js";import{f as te,b as ae,d as ie}from"./MipChain-N45aSQ2N.js";import{m as oe}from"./TextureCompress-C7ZH-gRi.js";import{m as H,g as q}from"./TextureSets-Cx4Hh_3f.js";import{l as p,m as ne}from"./mathDet-laHKZuJM.js";import{S as re,C as le,a as E,ed as se,em as $,D as G,l as fe,as as ce,at as ve}from"./three.core-BG5Iv3B7.js";import{G as J}from"./GBuffer-aJtQ9qTC.js";const _=2048,K={plane:{x:16,y:16,w:736,h:736,leaf:!0},small:{x:784,y:16,w:736,h:736,leaf:!0},cypress:{x:16,y:784,w:736,h:736,leaf:!0},pine:{x:784,y:784,w:736,h:736,leaf:!0},shrub:{x:1552,y:16,w:480,h:480,leaf:!0},grass:{x:1552,y:528,w:480,h:480,leaf:!0},frond:{x:16,y:1552,w:1504,h:480,leaf:!0},barkPlane:{x:1544,y:1040,w:152,h:1e3,bark:!0},barkDark:{x:1712,y:1040,w:136,h:1e3,bark:!0},barkPalm:{x:1864,y:1040,w:176,h:1e3,bark:!0}};function Xe(e){const t=K[e],a=_;return{u0:t.x/a,v0:t.y/a,u1:(t.x+t.w)/a,v1:(t.y+t.h)/a}}const Y=428,Q={...Object.fromEntries([0,1,2,3,4,5].map(e=>[`t${e}`,{x:12+572*(e%3),y:12+572*(e/3|0),w:560,h:560,leaf:!0}])),frond:{x:12,y:1160,w:1560,h:420,leaf:!0},leaflet:{x:1588,y:1160,w:128,h:420,bark:!0},...Object.fromEntries([0,1,2,3].map(e=>[`s${e}`,{x:12+Y*e,y:1596,w:420,h:420,leaf:!0}])),...Object.fromEntries([0,1,2,3].map(e=>[`b${e}`,{x:1740+152*(e%2),y:12+1024*(e>>1),w:136,h:1e3,bark:!0}]))};function Ze(e){const t=Q[e],a=_;return{u0:t.x/a,v0:t.y/a,u1:(t.x+t.w)/a,v1:(t.y+t.h)/a}}const w=(e,t,a,l=1)=>`hsla(${e.toFixed(1)},${Math.max(0,t).toFixed(1)}%,${Math.max(0,Math.min(100,a)).toFixed(1)}%,${l})`;function ue(e,t,a){const l=[{a:0,r:.56},{a:.92+(a()-.5)*.15,r:.5},{a:-.92+(a()-.5)*.15,r:.5},{a:1.8,r:.33},{a:-1.8,r:.33}],f=.9+a()*.2,o=.25,c=-.47*t,n=44;for(let i=0;i<=n;i++){const r=-Math.PI+2*Math.PI*i/n;let s=o*.92;for(const m of l){let h=Math.abs(r-m.a);h>Math.PI&&(h=2*Math.PI-h);const g=.44;h<g&&(s=Math.max(s,o+(m.r*f-o)*Math.pow(1-h/g,1.35)))}let v=Math.abs(Math.abs(r)-Math.PI);v<.4&&(s*=.55+.45*(v/.4)),s*=1+(a()-.5)*.05;const u=Math.sin(r)*s*t,d=c-Math.cos(r)*s*t;i===0?e.moveTo(u,d):e.lineTo(u,d)}e.closePath()}function de(e,t,a){const l=a*t*.75;e.moveTo(0,0),e.bezierCurveTo(l,-.14*t,l*1.05,-.68*t,0,-t),e.bezierCurveTo(-l*1.05,-.68*t,-l,-.14*t,0,0),e.closePath()}function me(e,t,a,l,f,o,c,n,i,r,s){e.save(),e.translate(a,l),e.rotate(f),e.translate(0,o*.5),e.strokeStyle=w(c-12,n*.6,i*.75),e.lineWidth=Math.max(1,o*.035),e.beginPath(),e.moveTo(0,o*.14),e.lineTo(0,0),e.stroke(),e.beginPath(),t==="palmate"?ue(e,o,r):de(e,o,s),e.fillStyle=w(c,n,i),e.fill(),e.save(),e.clip();const v=r()<.5?-1:1;e.fillStyle=`rgba(10,20,0,${(.06+r()*.08).toFixed(3)})`,e.fillRect(v<0?-o:0,-o*1.2,o,o*1.3);const u=e.createLinearGradient(0,0,0,-o);if(u.addColorStop(0,"rgba(0,0,0,0.12)"),u.addColorStop(1,`rgba(255,255,210,${(.04+r()*.08).toFixed(3)})`),e.fillStyle=u,e.fillRect(-o,-o*1.2,2*o,o*1.3),e.strokeStyle=w(c-6,n*.55,Math.min(78,i+13),.5),e.lineWidth=Math.max(.7,o*.022),e.beginPath(),e.moveTo(0,0),e.lineTo(0,-o*.9),t==="palmate")for(const d of[.92,-.92,1.8,-1.8]){const m=Math.abs(d)>1.5?.3:.46;e.moveTo(0,-.12*o),e.lineTo(Math.sin(d)*m*o,-.47*o-Math.cos(d)*m*o)}e.stroke(),e.restore(),e.restore()}function he(e,t,a,l,f){const o=[f()*6.28,f()*6.28,f()*6.28],c=n=>1+.1*Math.sin(3*n+o[0])+.07*Math.sin(5*n+o[1])+.05*Math.sin(8*n+o[2]);return(n,i,r=1)=>{const s=(n-e)/a,v=(i-t)/l,u=c(Math.atan2(v,s))*r;return s*s+v*v<=u*u}}function N(e,t,a,l){const f=t.x+t.w*.5,o=t.y+t.h*.985,c=f,n=t.y+t.h*(l.ecy??.48),i=t.w*(l.erx??.45),r=t.h*(l.ery??.44),s=he(c,n,i,r,a);e.save(),e.beginPath(),e.rect(t.x,t.y,t.w,t.h),e.clip(),e.lineCap="round",e.lineJoin="round";const v=[c+(a()-.5)*i*.3,n-r*.55];e.strokeStyle=w(28,22,20),e.lineWidth=l.twigW??7,e.beginPath(),e.moveTo(f,o),e.quadraticCurveTo(f+(a()-.5)*40,p(o,v[1],.5),v[0],v[1]),e.stroke();const u=7+(a()*4|0);for(let m=0;m<u;m++){const h=.12+.8*m/u,g=p(f,v[0],h),T=p(o,v[1],h);let P=0,y=0;for(let b=0;b<30&&(P=c+(a()*2-1)*i,y=n+(a()*2-1)*r,!(s(P,y,.85)&&y<T));b++);e.lineWidth=(l.twigW??7)*(.35+.3*(1-h)),e.beginPath(),e.moveTo(g,T),e.quadraticCurveTo(p(g,P,.5)+(a()-.5)*30,p(T,y,.5)-20,P,y),e.stroke()}const d=[];for(let m=0,h=0;m<l.count&&h<l.count*30;h++){const g=c+(a()*2-1)*i*1.1,T=n+(a()*2-1)*r*1.1;s(g,T,.96)&&(d.push({x:g,y:T,d:a()}),m++)}d.sort((m,h)=>m.d-h.d);for(const m of d){const h=m.x-f,g=m.y-o,T=m.x-c,P=m.y-n;let y=Math.atan2(h*.6+T,-(g*.6+P));y+=(a()-.5)*1.2;const b=l.size*(.72+a()*.56)*(.85+.3*m.d),M=(m.y-(n-r))/(2*r),F=p(l.hue[0],l.hue[1],a()),I=p(l.sat[0],l.sat[1],a()),S=p(l.light[0],l.light[1],m.d)*(1.1-.2*M)+(a()-.5)*5;me(e,l.shape,m.x,m.y,y,b,F,I,S,a,l.aspect??.42)}e.restore()}function ge(e,t,a){const l=t.x+t.w/2,f=t.y+t.h*.52;e.save(),e.beginPath(),e.rect(t.x,t.y,t.w,t.h),e.clip(),e.lineCap="round";const o=[];for(let c=0;c<46;c++){const n=a()*Math.PI*2,i=Math.sqrt(a())*.36;o.push({x:l+Math.cos(n)*i*t.w,y:f+Math.sin(n)*i*t.h*.82,rad:t.w*(.075+a()*.07),d:a()})}o.sort((c,n)=>c.d-n.d),e.strokeStyle=w(25,20,16),e.lineWidth=6;for(let c=0;c<6;c++){const n=o[a()*o.length|0];e.beginPath(),e.moveTo(l,t.y+t.h*.97),e.quadraticCurveTo(p(l,n.x,.5),p(t.y+t.h,n.y,.6),n.x,n.y),e.stroke()}for(const c of o)for(let n=0;n<230;n++){const i=a()*Math.PI*2,r=Math.pow(a(),.7)*c.rad,s=c.x+Math.cos(i)*r,v=c.y+Math.sin(i)*r,u=8+a()*12,d=i+(a()-.5)*1.3,m=r/c.rad,h=v<c.y?1:.55,g=13+15*m*h+c.d*7+(a()-.5)*5;e.strokeStyle=w(98+a()*30,30+a()*14,g),e.lineWidth=3+a()*2.6,e.beginPath(),e.moveTo(s,v),e.quadraticCurveTo(s+Math.cos(d)*u*.5+(a()-.5)*6,v+Math.sin(d)*u*.5+(a()-.5)*6,s+Math.cos(d)*u,v+Math.sin(d)*u),e.stroke()}e.restore()}function pe(e,t,a){const l=t.x+t.w/2,f=t.y+t.h*.98;e.save(),e.beginPath(),e.rect(t.x,t.y,t.w,t.h),e.clip(),e.lineCap="round";const o=[],c=6;for(let n=0;n<c;n++){const i=-Math.PI/2+(n/(c-1)-.5)*1.7+(a()-.5)*.15,r=t.h*(.5+a()*.3),s=l+Math.cos(i)*r,v=f+Math.sin(i)*r;e.strokeStyle=w(25,25,22),e.lineWidth=7,e.beginPath(),e.moveTo(l,f),e.lineTo(s,v),e.stroke();for(let u=0;u<6;u++){const d=.28+.72*u/5;o.push({x:p(l,s,d),y:p(f,v,d),a:i,d:a(),s:.75+.35*d})}}o.sort((n,i)=>n.d-i.d);for(const n of o)for(let i=0;i<95;i++){const r=n.a+(a()-.5)*2.4,s=t.w*(.1+a()*.09)*n.s,v=n.x+(a()-.5)*8,u=n.y+(a()-.5)*8,d=19+a()*18+n.d*8;e.strokeStyle=w(82+a()*26,30+a()*20,d),e.lineWidth=1.6+a()*1.1,e.beginPath(),e.moveTo(v,u),e.quadraticCurveTo(v+Math.cos(r)*s*.5,u+Math.sin(r)*s*.5+4,v+Math.cos(r)*s,u+Math.sin(r)*s),e.stroke()}e.restore()}function ye(e,t,a){e.save(),e.beginPath(),e.rect(t.x,t.y,t.w,t.h),e.clip();const l=t.y+t.h,f=[];for(let o=0;o<190;o++)f.push({x:t.x+14+a()*(t.w-28),d:a()});f.sort((o,c)=>o.d-c.d);for(const o of f){const c=t.h*(.4+a()*.56),n=(a()-.5)*.55*c,i=4+a()*7,r=a()<.28,s=r?48+a()*12:75+a()*30,v=r?35+a()*15:32+a()*22,u=e.createLinearGradient(0,l,0,l-c);u.addColorStop(0,w(s,v*.8,13+o.d*5)),u.addColorStop(1,w(s,v,(r?46:34)+o.d*9)),e.fillStyle=u,e.beginPath(),e.moveTo(o.x-i/2,l+2),e.quadraticCurveTo(o.x-i/4+n*.35,l-c*.6,o.x+n,l-c),e.quadraticCurveTo(o.x+i/4+n*.35,l-c*.6,o.x+i/2,l+2),e.closePath(),e.fill()}e.restore()}function we(e,t,a){const l=t.x+6,f=t.x+t.w-6,o=t.y+t.h/2,c=t.h/2-5;e.save(),e.beginPath(),e.rect(t.x,t.y,t.w,t.h),e.clip(),e.lineCap="round";const n=s=>[p(l,f,s),o],i=125,r=[];for(const s of[-1,1])for(let v=0;v<i;v++){const u=.03+.96*v/i+(a()-.5)*.004;r.push({t:u,side:s,d:a()})}r.sort((s,v)=>s.d-v.d);for(const s of r){const{t:v,side:u}=s,[d,m]=n(v),h=v<.13,g=(h?.62:.78)+(a()-.5)*.12,T=c/Math.sin(g),P=h?.2+v*2.2:.3+.7*Math.pow(Math.sin(Math.PI*Math.min(1,(v-.08)/1.02)),.75),y=T*P*(.9+a()*.1),b=Math.cos(g),M=u*Math.sin(g),F=d+b*y,I=m+M*y,S=h?2.2:4+4.5*P,D=d+b*y*.45,L=m+M*y*.45+3,V=-M,W=b,O=h?52+a()*10:78+a()*18,B=h?40:30+a()*14,x=h?42+a()*10:19+a()*12+s.d*6;e.fillStyle=w(O,B,x),e.beginPath(),e.moveTo(d,m),e.quadraticCurveTo(D+V*S,L+W*S,F,I),e.quadraticCurveTo(D-V*S,L-W*S,d,m),e.fill(),h||(e.strokeStyle=w(O-8,B*.6,x+12,.45),e.lineWidth=1,e.beginPath(),e.moveTo(d,m),e.lineTo(p(d,F,.9),p(m,I,.9)),e.stroke())}for(let s=0;s<24;s++){const v=s/24,u=(s+1)/24;e.strokeStyle=w(58,32,44-v*8),e.lineWidth=10-7*v,e.beginPath(),e.moveTo(...n(v)),e.lineTo(...n(u)),e.stroke()}e.restore()}function C(e,t,a){a(t),t-e.x<40&&a(t+e.w),e.x+e.w-t<40&&a(t-e.w)}function Te(e,t,a){e.save(),e.beginPath(),e.rect(t.x,t.y,t.w,t.h),e.clip(),e.fillStyle="#857d66",e.fillRect(t.x,t.y,t.w,t.h);const l=["#b9b092","#98936e","#73695d","#808366","#a69574","#5f5648","#aea888","#8a8a70"];for(let f=0;f<380;f++){const o=t.x+a()*t.w,c=t.y+a()*t.h,n=5+a()*20,i=n*(.7+a()*1.1),r=l[a()*l.length|0],s=[];for(let v=0;v<9;v++){const u=v/9*Math.PI*2,d=.65+a()*.5;s.push([Math.cos(u)*n*d,Math.sin(u)*i*d])}C(t,o,v=>{e.fillStyle=r,e.beginPath(),s.forEach(([u,d],m)=>m?e.lineTo(v+u,c+d):e.moveTo(v+u,c+d)),e.closePath(),e.fill()})}for(let f=0;f<4e3;f++)e.fillStyle=a()<.5?"rgba(40,35,25,0.18)":"rgba(255,250,230,0.12)",e.fillRect(t.x+a()*t.w,t.y+a()*t.h,1+a()*2,1+a()*2);e.restore()}function Pe(e,t,a){e.save(),e.beginPath(),e.rect(t.x,t.y,t.w,t.h),e.clip(),e.fillStyle="#4a3f35",e.fillRect(t.x,t.y,t.w,t.h),e.lineCap="round";for(let l=0;l<70;l++){const f=t.x+a()*t.w,o=3+a()*6,c=a()<.5?"#6e6052":"#5b4e42",n=[];let i=0;for(let r=t.y-10;r<t.y+t.h+20;r+=18)i+=(a()-.5)*5,n.push([i,r]);C(t,f,r=>{e.strokeStyle=c,e.lineWidth=o,e.beginPath(),n.forEach(([s,v],u)=>u?e.lineTo(r+s,v):e.moveTo(r+s,v)),e.stroke()})}for(let l=0;l<40;l++){const f=t.x+a()*t.w,o=[];let c=0;for(let n=t.y-10;n<t.y+t.h+20;n+=14)c+=(a()-.5)*4,o.push([c,n]);C(t,f,n=>{e.strokeStyle="#261f19",e.lineWidth=1.5+a()*1.5,e.beginPath(),o.forEach(([i,r],s)=>s?e.lineTo(n+i,r):e.moveTo(n+i,r)),e.stroke()})}for(let l=0;l<260;l++){const f=t.x+a()*t.w,o=t.y+a()*t.h,c=4+a()*10;e.strokeStyle="rgba(25,20,15,0.6)",e.lineWidth=1.2,C(t,f,n=>{e.beginPath(),e.moveTo(n,o),e.lineTo(n+c,o+(a()-.5)*3),e.stroke()})}e.restore()}function be(e,t,a){e.save(),e.beginPath(),e.rect(t.x,t.y,t.w,t.h),e.clip(),e.fillStyle="#5d5142",e.fillRect(t.x,t.y,t.w,t.h);const l=14,f=t.w/l,o=10;for(let c=0,n=t.y-o;n<t.y+t.h+o;c++,n+=o*.62)for(let i=0;i<l;i++){if(a()<.12)continue;const r=t.x+(i+c%2*.5+(a()-.5)*.25)*f,s=.78+a()*.4;C(t,r,v=>{const u=e.createLinearGradient(0,n-o*.55,0,n+o*.55);u.addColorStop(0,`rgb(${160*s|0},${142*s|0},${114*s|0})`),u.addColorStop(.6,`rgb(${118*s|0},${102*s|0},${80*s|0})`),u.addColorStop(1,`rgb(${70*s|0},${58*s|0},${45*s|0})`),e.fillStyle=u,e.beginPath(),e.moveTo(v,n-o*.55),e.lineTo(v+f*.52,n),e.lineTo(v,n+o*.55),e.lineTo(v-f*.52,n),e.closePath(),e.fill(),e.strokeStyle="rgba(40,32,24,0.55)",e.lineWidth=1,e.stroke()})}for(let c=0;c<1500;c++)e.fillStyle=a()<.5?"rgba(30,24,18,0.25)":"rgba(210,190,150,0.12)",e.fillRect(t.x+a()*t.w,t.y+a()*t.h,1,2+a()*5);e.restore()}const _e=[["plane",0,0],["small",1,0],["cypress",0,1],["pine",1,1]],Re=.52,et=[[.523,-.011,.456,.15],[.495,1.102,.538,.18],[.456,-1.04,.55,.179],[.304,1.069,.32,.098],[.265,-1.192,.393,.125],[.134,1.386,.487,.157],[.152,-1.687,.332,.106]];function Se(e){const t={},a=()=>{};for(const l in e)typeof e[l]=="function"&&(t[l]=a);return t.createLinearGradient=t.createRadialGradient=()=>({addColorStop:a}),t}function tt(e=7,t=null){if(typeof document>"u")return null;const a=_,l=K,f=H(a),o=q(f),c=ne(e),n=t?Se(o):o;if(N(n,l.plane,c,{shape:"palmate",count:720,size:66,hue:[78,98],sat:[34,48],light:[30,43],twigW:7,erx:.48,ery:.47}),N(n,l.small,c,{shape:"oval",count:2500,size:34,aspect:.5,hue:[86,112],sat:[32,46],light:[25,38],twigW:5,erx:.48,ery:.47}),ge(n,l.cypress,c),pe(n,l.pine,c),N(o,l.shrub,c,{shape:"oval",count:700,size:30,aspect:.55,hue:[84,125],sat:[28,46],light:[15,33],twigW:4,ecy:.5,erx:.47,ery:.46}),ye(o,l.grass,c),we(o,l.frond,c),Te(o,l.barkPlane,c),Pe(o,l.barkDark,c),be(o,l.barkPalm,c),t){const i=t.height/2,r=l.barkDark;for(const[s,v,u]of _e){const d=l[s];o.clearRect(d.x,d.y,d.w,d.h),o.drawImage(t,v*i,u*i,i,i,d.x,d.y,d.w,d.h)}t.width>2*i&&o.drawImage(t,2*i,0,t.width-2*i,t.height,r.x,r.y,r.w,r.h)}return X(o,l)}function at(e){if(typeof document>"u")return null;const t=q(H(_));return t.drawImage(e,0,0,_,_),X(t,Q)}function X(e,t){const a=_,l=e.getImageData(0,0,a,a),f=new Uint8Array(l.data.buffer);for(let i=0;i<f.length;i+=4)f[i+3]<12&&(f[i]=52,f[i+1]=64,f[i+2]=34,f[i+3]=0);for(const i of Object.values(t))i.leaf&&te(f,a,Math.max(0,i.x-12),Math.max(0,i.y-12),i.w+24,i.h+24);for(const i of Object.values(t))if(i.bark){for(let r=i.y;r<i.y+i.h;r++)for(let s=i.x;s<i.x+i.w;s++)f[(r*a+s)*4+3]=255;for(let r=i.y;r<i.y+i.h;r++)for(let s=1;s<=8;s++){const v=(r*a+i.x-s)*4,u=(r*a+i.x+i.w-1+s)*4,d=(r*a+i.x+i.w-s)*4,m=(r*a+i.x+s-1)*4;if(i.x-s>=0)for(let h=0;h<4;h++)f[v+h]=f[d+h];if(i.x+i.w-1+s<a)for(let h=0;h<4;h++)f[u+h]=f[m+h]}for(let r=1;r<=8;r++){const s=i.y-r,v=i.y+i.h-1+r;for(let u=i.x-8;u<i.x+i.w+8;u++)if(!(u<0||u>=a)){if(s>=0)for(let d=0;d<4;d++)f[(s*a+u)*4+d]=f[(i.y*a+u)*4+d];if(v<a)for(let d=0;d<4;d++)f[(v*a+u)*4+d]=f[((i.y+i.h-1)*a+u)*4+d]}}}const o=Object.values(t).map(i=>({x:i.x,y:i.y,w:i.w,h:i.h,cov:!!i.leaf})),c=ae(f,a,a,o,!0),n=ie(c,re);return n.anisotropy=4,n.name="vegAtlas",oe(n,"rgba"),{texture:n,levels:c}}const A=`
float vegIGN( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
float vegHash( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
`,Z=`
vec3 vegTint( vec3 c, float jit, vec4 tint ) {
  c *= ( 0.86 + 0.28 * jit ) * mix( vec3( 1.05, 1.03, 0.86 ), vec3( 0.93, 1.0, 1.08 ), fract( jit * 7.7 ) );
  float l = dot( c, vec3( 0.299, 0.587, 0.114 ) );
  return mix( c, l * tint.rgb * 2.4, tint.a );
}
`,z=`reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}`,Ee=`reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	#ifdef VEG_LIGHTING
	{
		float vnl = dot( geometryNormal, directLight.direction );
		float vWrap = saturate( ( vnl + 0.8 ) / 1.8 ) - saturate( vnl );
		float vBack = pow( saturate( dot( - geometryViewDir, directLight.direction ) ), 3.0 );
		reflectedLight.directDiffuse += directLight.color * BRDF_Lambert( material.diffuseColor ) * vLeaf * ( vWrap + vBack * 1.1 * vec3( 1.0, 1.15, 0.5 ) );
	}
	#endif
	#ifdef FOLIAGE_LIGHT
	{ // applyFoliageLighting: uFoliage = (wrap, translucency, rim, ambient lift), uFoliageTint = transmitted colour
		float fnl = dot( geometryNormal, directLight.direction );
		float fWrap = saturate( ( fnl + uFoliage.x ) / ( 1.0 + uFoliage.x ) ) - saturate( fnl );
		float fToward = saturate( dot( - geometryViewDir, directLight.direction ) );
		float fBack = pow( fToward, 4.0 ) * 0.7 + pow( fToward, 16.0 ) * 0.6;
		float fRim = pow( 1.0 - saturate( abs( dot( geometryNormal, geometryViewDir ) ) ), 2.5 ) * ( 0.25 + 0.75 * fToward );
		vec3 fAlb = material.diffuseColor;
		reflectedLight.directDiffuse += directLight.color * ( BRDF_Lambert( fAlb ) * ( fWrap + fBack * uFoliage.y * uFoliageTint * 3.0 )
			+ fRim * uFoliage.z * ( fAlb * 0.6 + 0.03 ) * uFoliageTint );
	}
	#endif
}`;function k(e){const t=ee.lights_physical_pars_fragment;return t.includes(z)?e.replace("#include <lights_physical_pars_fragment>",t.replace(z,Ee)):(console.warn("[trees] lighting patch anchor not found"),e)}const Me=`
uniform float uTime;
uniform float uTimePrev; // the wind's time at the last frame drawn (G-buffer velocity)
uniform vec3 uViewPos;
uniform vec4 uFade; // x fade start, y fade end, z wind strength, w per-instance card drop fraction
attribute vec4 veg;
#if defined( VEG_TINT ) || defined( VEG_TILES )
attribute vec4 aTint;
#endif
#ifdef VEG_TINT
varying vec4 vTint;
#endif
varying float vLeaf;
varying float vFade;
varying float vJit;
#ifdef VEG_NEAR_FADE
uniform vec2 uNearFade; // fade-in start, end (the hero level fades out over the same span)
varying float vFadeIn;
#endif
vec3 vegWind, vegWindPrev;
`+A+`
// sway (crown-weighted, gusts travelling across the city) + leaf flutter at time t; ph the tree's phase, w its weight
vec3 vegWindAt( float t, vec3 iP, float ph, float w ) {
	vec2 dirW = vec2( 0.8, 0.6 );
	float g = 0.55 + 0.45 * sin( t * 0.33 + iP.x * 0.004 + iP.z * 0.003 );
	float s1 = sin( t * 1.2 + ph ) * 0.6 + sin( t * 2.3 + ph * 1.7 ) * 0.25;
	float s2 = cos( t * 1.05 + ph * 2.1 ) * 0.35;
	vec3 o = vec3( 0.0 );
	o.xz = ( dirW * ( 0.35 + s1 ) + vec2( - dirW.y, dirW.x ) * s2 ) * g * w;
	o.y = - abs( s1 ) * w * g * 0.12;
	float fl = sin( t * 6.3 + veg.z * 61.0 + ph ) * veg.w * 0.05 * ( 0.4 + g );
	return o + vec3( 0.6, 1.0, - 0.45 ) * fl;
}
`,Ce=`
vec3 transformed = vec3( position );
vegWind = vec3( 0.0 ); vegWindPrev = vec3( 0.0 );
{
#ifdef USE_INSTANCING
	vec3 iP = instanceMatrix[ 3 ].xyz;
#else
	vec3 iP = vec3( 0.0 );
#endif
	float ih = vegHash( iP.xz );
	vJit = ih;
	vLeaf = veg.y;
#ifdef VEG_TINT
	vTint = aTint;
#endif
#ifdef VEG_TILES // planting: aTint.a is the sheet's tile an instance wears, not a tint
	vMapUv.x += floor( aTint.a + 0.5 ) * SHEET_TILE;
	#ifdef VEG_TINT
	vTint = vec4( 0.0 );
	#endif
#endif
	float dist = distance( uViewPos, iP );
	vFade = 1.0 - smoothstep( uFade.x, uFade.y, dist );
#ifdef VEG_DEPTH
	vFade *= 1.0 - smoothstep( 95.0, 125.0, dist ); // shadow casters only near the camera (shadow box is +-130 m)
#endif
#ifdef VEG_NEAR_FADE
	vFadeIn = smoothstep( uNearFade.x, uNearFade.y, dist );
	if ( vFadeIn <= 0.0 ) vFade = 0.0;
#endif
	if ( vFade <= 0.0 || ( veg.y > 0.5 && fract( veg.z * 13.17 + ih * 7.31 ) < uFade.w ) ) transformed = vec3( 0.0, -20.0, 0.0 );
	float w = veg.x * uFade.z;
	if ( w > 0.0 ) {
		vegWind = vegWindAt( uTime, iP, ih * 6.2831853, w );
#ifdef ENGINE_GBUFFER
		vegWindPrev = vegWindAt( uTimePrev, iP, ih * 6.2831853, w );
#endif
	}
}
`,Ae=`
vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition.xyz += vegWind;
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;
`+J+`
#ifdef ENGINE_GBUFFER
	vEngineClipPrev += engineViewToPrevClip * vec4( mat3( modelViewMatrix ) * ( vegWindPrev - vegWind ), 0.0 );
#endif
`,Fe=`
#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition.xyz += vegWind;
	worldPosition = modelMatrix * worldPosition;
#endif
`,R=`
varying float vFade;
#ifdef VEG_NEAR_FADE
varying float vFadeIn;
#endif
`,Ie=R+`
varying float vLeaf;
varying float vJit;
#ifdef VEG_TINT
varying vec4 vTint;
#endif
`+A+Z,j=`
if ( vFade < 0.999 && vegIGN( gl_FragCoord.xy ) > vFade ) discard;
#ifdef VEG_NEAR_FADE
if ( vFadeIn < 0.999 && vegIGN( gl_FragCoord.xy ) <= 1.0 - vFadeIn ) discard; // complementary to the hero level's fade-out
#endif
`,Ne=`
#ifdef USE_MAP
	diffuseColor *= texture2D( map, vMapUv );
#endif
#ifdef VEG_TINT
	if ( vLeaf > 0.5 ) diffuseColor.rgb = vegTint( diffuseColor.rgb, vJit, vTint );
#endif
`,Ge=`
float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
vec3 normal = normalize( vNormal + vec3( 0.0, 1e-3, 0.0 ) ); // (never of length zero: a leaf's corners can face opposite ways)
#ifdef DOUBLE_SIDED
	normal *= mix( faceDirection, 1.0, step( 0.5, vLeaf ) );
#endif
vec3 nonPerturbedNormal = normal;
`;function U(e,t){return e=e.replace("#include <common>",`#include <common>
`+Me).replace("#include <begin_vertex>",Ce).replace("#include <project_vertex>",Ae),t&&(e=e.replace("#include <worldpos_vertex>",Fe)),e}function it(e,t,a){const l={value:new E(a.start,a.end,a.wind??1,a.drop??0)},f=a.near?{value:new fe(a.near.start,a.near.end)}:null,o={...f&&{VEG_NEAR_FADE:""},...a.tiles&&{VEG_TILES:"",SHEET_TILE:(Y/_).toFixed(6)}},c=(f?"-n":"")+(a.tiles?"-t":""),n=new $({map:e,vertexColors:!0,roughness:.8,metalness:0,side:G,alphaTest:.5,alphaToCoverage:!0,envMapIntensity:.9});n.defines={VEG_LIGHTING:"",VEG_TINT:"",...o},n.onBeforeCompile=r=>{r.uniforms.uTime=t.uTime,r.uniforms.uTimePrev=t.uTimePrev,r.uniforms.uViewPos=t.uViewPos,r.uniforms.uFade=l,f&&(r.uniforms.uNearFade=f),r.vertexShader=U(r.vertexShader,!0);let s=r.fragmentShader.replace("#include <common>",`#include <common>
`+Ie).replace("#include <clipping_planes_fragment>",`#include <clipping_planes_fragment>
`+j).replace("#include <map_fragment>",Ne).replace("#include <normal_fragment_begin>",Ge);r.fragmentShader=k(s)},n.customProgramCacheKey=()=>"veg-near-v1"+c,n.userData.uFade=l;const i=new ce({depthPacking:ve,map:e,alphaTest:.5,side:G});return i.defines={VEG_DEPTH:"",...o},a.castNear&&delete i.defines.VEG_NEAR_FADE,i.onBeforeCompile=r=>{r.uniforms.uTime=t.uTime,r.uniforms.uViewPos=t.uViewPos,r.uniforms.uFade=l,f&&(r.uniforms.uNearFade=f),r.vertexShader=U(r.vertexShader,!1),r.fragmentShader=r.fragmentShader.replace("#include <common>",`#include <common>
`+R+A).replace("#include <clipping_planes_fragment>",`#include <clipping_planes_fragment>
`+j)},i.customProgramCacheKey=()=>"veg-depth-v1"+c+(a.castNear?"c":""),n.userData.depth=i,n}const ke=`
uniform vec3 uViewPos;
uniform vec4 uFade;          // x fade-in start, y fade-in end
uniform vec4 uSpecies[ 8 ];  // local bounding sphere centre xyz, radius
uniform vec4 uAtlas;         // columns, cell width (uv), cell height (uv), inner padding (cell fraction)
attribute vec4 iPos;         // x, ground y, z, yaw
attribute vec4 iScl;         // horizontal scale, vertical scale, species, -
attribute vec4 aTint;
varying vec4 vTint;
varying float vFade;
varying float vJit;
varying vec2 vQ;
varying vec4 vCA;
varying vec4 vCB;
varying vec3 vW;
varying vec2 vYaw;
vec3 impC; vec3 impR; vec3 impU; float impRw; float impRh;
vec2 impCell( float sp, float row, float k ) {
  float idx = sp * 20.0 + ( row < 1.5 ? row * 8.0 + k : 16.0 + k );
  float col = mod( idx, uAtlas.x ), r = floor( idx / uAtlas.x );
  return vec2( col * uAtlas.y, r * uAtlas.z );
}
`+A,De=`
{
	float sp = floor( iScl.z + 0.5 );
	vec4 S = uSpecies[ int( sp ) ];
	float cy = cos( iPos.w ), sy = sin( iPos.w );
	vYaw = vec2( cy, sy );
	impC = iPos.xyz + vec3( S.x * cy + S.z * sy, S.y, - S.x * sy + S.z * cy ) * vec3( iScl.x, iScl.y, iScl.x );
	vec3 toCam = uViewPos - impC;
	float dist = length( toCam );
	vec3 f = toCam / max( dist, 1e-3 );
	impR = cross( vec3( 0.0, 1.0, 0.0 ), f );
	float rl = length( impR );
	impR = rl > 1e-4 ? impR / rl : vec3( 1.0, 0.0, 0.0 );
	impU = cross( f, impR );
	impRw = S.w * iScl.x; impRh = S.w * iScl.y;
	vFade = smoothstep( uFade.x, uFade.y, dist );
	vJit = vegHash( iPos.xz );
	vTint = aTint;
	vQ = position.xy * 0.5 + 0.5;
	// view direction in the tree's local frame -> baked cell pair per elevation row
	vec3 fl = vec3( f.x * cy - f.z * sy, f.y, f.x * sy + f.z * cy );
	float az = atan( fl.x, fl.z );
	float el = degrees( asin( clamp( fl.y, -1.0, 1.0 ) ) );
	float e = clamp( ( el - 10.0 ) / 35.0, 0.0, 2.0 );
	float e0 = min( floor( e ), 1.0 ), we = e - e0, e1 = e0 + 1.0;
	float a8 = fract( az / 6.2831853 ) * 8.0;
	float a0 = floor( a8 ), wa = a8 - a0;
	float n1 = e1 > 1.5 ? 4.0 : 8.0;
	float b4 = fract( az / 6.2831853 ) * n1;
	float b0 = floor( b4 ), wb = b4 - b0;
	vCA = vec4( impCell( sp, e0, a0 ), impCell( sp, e0, mod( a0 + 1.0, 8.0 ) ) );
	vCB = vec4( impCell( sp, e1, b0 ), impCell( sp, e1, mod( b0 + 1.0, n1 ) ) );
	vW = vec3( wa, wb, we );
}
vec3 objectNormal = normalize( uViewPos - impC );
`,Le=`
vec3 transformed = impC + impR * position.x * impRw + impU * position.y * impRh;
if ( vFade <= 0.0 ) transformed = impC;
`,Ve=`
vec4 mvPosition = modelViewMatrix * vec4( transformed, 1.0 );
gl_Position = projectionMatrix * mvPosition;
`+J,We=`
#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = modelMatrix * vec4( transformed, 1.0 );
#endif
`,Oe=`
uniform sampler2D uNormalAtlas;
uniform vec4 uAtlas;
varying vec4 vTint;
varying float vFade;
varying float vJit;
varying vec2 vQ;
varying vec4 vCA;
varying vec4 vCB;
varying vec3 vW;
varying vec2 vYaw;
float vLeaf;
`+A+Z,Be=`
if ( vFade < 0.999 && vegIGN( gl_FragCoord.xy ) <= 1.0 - vFade ) discard;
`,xe=`
vLeaf = 1.0;
vec2 iq = uAtlas.w + vQ * ( 1.0 - 2.0 * uAtlas.w );
vec2 ics = uAtlas.yz;
vec4 iA = mix( texture2D( map, vCA.xy + iq * ics ), texture2D( map, vCA.zw + iq * ics ), vW.x );
vec4 iB = mix( texture2D( map, vCB.xy + iq * ics ), texture2D( map, vCB.zw + iq * ics ), vW.y );
vec4 iAlb = mix( iA, iB, vW.z );
vec4 nA = mix( texture2D( uNormalAtlas, vCA.xy + iq * ics ), texture2D( uNormalAtlas, vCA.zw + iq * ics ), vW.x );
vec4 nB = mix( texture2D( uNormalAtlas, vCB.xy + iq * ics ), texture2D( uNormalAtlas, vCB.zw + iq * ics ), vW.y );
vec4 iNrm = mix( nA, nB, vW.z );
diffuseColor *= iAlb;
diffuseColor.rgb = vegTint( diffuseColor.rgb * 0.93, vJit, vTint );
`,ze=`
float faceDirection = 1.0;
vec3 nObj = iNrm.xyz * 2.0 - 1.0;
nObj = length( nObj ) > 0.05 ? normalize( nObj ) : vec3( 0.0, 1.0, 0.0 );
vec3 nW = vec3( vYaw.x * nObj.x + vYaw.y * nObj.z, nObj.y, - vYaw.y * nObj.x + vYaw.x * nObj.z );
vec3 normal = normalize( ( viewMatrix * vec4( nW, 0.0 ) ).xyz );
vec3 nonPerturbedNormal = normal;
`;function ot(e,t,a,l,f,o){const c={value:new E(o.start,o.end,0,0)},n={value:Array.from({length:8},(v,u)=>{const d=l[u];return d?new E(d.cx,d.cy,d.cz,d.r):new E(0,0,0,1)})},i={value:new E(f.cols,f.cellU,f.cellV,f.pad)},r={value:t},s=new $({map:e,roughness:.85,metalness:0,alphaTest:.5,alphaToCoverage:!0,side:G,envMapIntensity:.9});return s.defines={VEG_LIGHTING:""},s.onBeforeCompile=v=>{Object.assign(v.uniforms,{uViewPos:a.uViewPos,uFade:c,uSpecies:n,uAtlas:i,uNormalAtlas:r}),v.vertexShader=v.vertexShader.replace("#include <common>",`#include <common>
`+ke).replace("#include <beginnormal_vertex>",De).replace("#include <begin_vertex>",Le).replace("#include <project_vertex>",Ve).replace("#include <worldpos_vertex>",We);const u=v.fragmentShader.replace("#include <common>",`#include <common>
`+Oe).replace("#include <clipping_planes_fragment>",`#include <clipping_planes_fragment>
`+Be).replace("#include <map_fragment>",xe).replace("#include <normal_fragment_begin>",ze);v.fragmentShader=k(u)},s.customProgramCacheKey=()=>"veg-impostor-v1",s.userData.uFade=c,s.userData.impostor={uAtlas:i,uSpecies:n},s}const je={wrap:.6,translucency:.7,rim:1.2,ambient:.35,tint:[1,.82,.5]};function Ue(e,t=!0){if(!t||!e||!e.isMeshStandardMaterial)return null;if(e.userData.foliageLight)return e.userData.foliageLight;const a={...je,...t===!0?{}:t},l={uFoliage:{value:new E(a.wrap,a.translucency,a.rim,a.ambient)},uFoliageTint:{value:new le(a.tint[0],a.tint[1],a.tint[2])}};e.userData.foliageLight=l,e.defines={...e.defines||{},FOLIAGE_LIGHT:""};const f=e.onBeforeCompile,o=e.customProgramCacheKey!==se.prototype.customProgramCacheKey?e.customProgramCacheKey:null,c=f?f.toString():"";return e.onBeforeCompile=function(n,i){f&&f.call(this,n,i),Object.assign(n.uniforms,l);let r=n.fragmentShader.replace("#include <common>",`#include <common>
uniform vec4 uFoliage;
uniform vec3 uFoliageTint;`);r=k(r),n.fragmentShader=r.replace("#include <lights_fragment_end>",`#include <lights_fragment_end>
reflectedLight.indirectDiffuse *= 1.0 + uFoliage.w;`)},e.customProgramCacheKey=function(){return(o?o.call(this):c)+"|foliage-light-v1"},e.needsUpdate=!0,l}function nt(e,t=!0,a=null){let l=0;return!e||!t||e.traverse(f=>{const o=Array.isArray(f.material)?f.material:f.material?[f.material]:[];for(const c of o)c.isMeshStandardMaterial&&!c.userData.foliageLight&&(!a||a(c,f))&&Ue(c,t)&&l++}),l}export{je as D,et as L,K as V,nt as a,Re as b,tt as c,it as d,Ue as e,ot as f,_ as g,at as m,Ze as s,Xe as v};
