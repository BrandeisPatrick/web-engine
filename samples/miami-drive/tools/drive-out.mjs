// Drives out of South Beach, no browser: the fleet's saloon on VehicleController in the world's own PhysicsWorld goes from
// Ocean Drive to every start and to places at every edge of the map (or back), along the shortest way on the map's roads
// (its one-way streets kept), slowing for the turns. Per drive: length, time, hits (3 m/s or more lost at once, with the
// colliders there), falls, the farthest it was off the line, whether it arrived.
//   node --import ./test/helpers/dom-shim.mjs samples/miami-drive/tools/drive-out.mjs samples/public/miami/map/city.json [name regexp] [back]
import fs from 'node:fs'; import * as THREE from 'three';
import { MapWorld, registerVehicleModel, roadStyle } from '@vibe/engine/world'; import { VehicleController } from '@vibe/engine/physics';
import { FLEET_CARS, carSpec } from '../../shared/fleet.js';
const log=console.log; for(const k of ['info','log','warn'])console[k]=()=>{};
const map=JSON.parse(fs.readFileSync(process.argv[2])); for(const r of map.roads)if(r.n==='Ocean Drive'&&r.c!=='footway'&&r.o){delete r.o;r.l=Math.max(2,r.l||2);}
const starts=structuredClone(map.starts); const raw=structuredClone(map.roads);
const w=new MapWorld({scene:new THREE.Scene(),renderer:null,data:{map,farlandUrl:false},terrain:false,traffic:false,streaming:false,physics:true,filler:false,roads:{bridgeRules:true},verge:true,edges:{inset:6}}); await w.load(()=>{});
const o=w.offset, phys=w.physics;
const drv=/^(motorway|trunk|primary|secondary|tertiary)(_link)?$|^(unclassified|residential|living_street|road)$/, key=p=>`${Math.round(p[0]*10)},${Math.round(p[1]*10)}`;
const N=new Map(); const node=p=>{const k=key(p);if(!N.has(k))N.set(k,{p,out:[]});return N.get(k);}; const F={motorway:.6,trunk:.8,primary:1,secondary:1.1,tertiary:1.2};
for(const r of raw){if(!drv.test(r.c))continue;const st=roadStyle(r),c=F[r.c.replace('_link','')]??1.6;for(let i=1;i<r.p.length;i++){const a=node(r.p[i-1]),b=node(r.p[i]),l=Math.hypot(b.p[0]-a.p[0],b.p[1]-a.p[1]);if(l<.05)continue;a.out.push([b,l*c,r,st]);if(!r.o)b.out.push([a,l*c,r,st]);}}
const nearest=(x,z)=>{let b=null,d=1e9;for(const n of N.values()){if(!n.out.length)continue;const e=Math.hypot(n.p[0]-x,n.p[1]-z);if(e<d){d=e;b=n;}}return b;};
const nearAny=(x,z)=>[...N.values()].map(n=>[Math.hypot(n.p[0]-x,n.p[1]-z),n]).filter(q=>q[0]<700).sort((a,b)=>a[0]-b[0]).map(q=>q[1]);
function route(a,b){const D=new Map([[a,0]]),P=new Map(),H=[[0,a]];const up=()=>{let i=H.length-1;while(i){const p=(i-1)>>1;if(H[p][0]<=H[i][0])break;[H[p],H[i]]=[H[i],H[p]];i=p;}},pop=()=>{const t=H[0],l=H.pop();if(H.length){H[0]=l;let i=0;for(;;){let m=i;for(const c of [2*i+1,2*i+2])if(c<H.length&&H[c][0]<H[m][0])m=c;if(m===i)break;[H[m],H[i]]=[H[i],H[m]];i=m;}}return t;};
 while(H.length){const [d,n]=pop();if(d>D.get(n))continue;if(n===b)break;for(const [m,c,r,st] of n.out){const e=d+c;if(e<(D.get(m)??1e18)){D.set(m,e);P.set(m,[n,r,st]);H.push([e,m]);up();}}}
 if(!P.has(b))return null;const S=[];for(let n=b;n!==a;){const [q,r,st]=P.get(n);S.unshift([q.p,n.p,r,st]);n=q;}return S;}
const plan=(P)=>{ // the speed at each point: 3 m/s2 round what turns within 9 m either side, 2.5 m/s2 of braking before it
 const s=[0];for(let i=1;i<P.length;i++)s.push(s[i-1]+Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]));
 const h=P.map((p,i)=>i+1<P.length?Math.atan2(P[i+1][0]-p[0],P[i+1][1]-p[1]):0),v=P.map((_,i)=>{let a=0;for(let j=i;j>0&&s[i]-s[j]<9;j--)if(j+1<P.length)a+=Math.abs(wrap(h[j]-h[j-1]));for(let j=i+1;j+1<P.length&&s[j]-s[i]<9;j++)a+=Math.abs(wrap(h[j]-h[j-1]));return a<.05?20:Math.max(4,Math.min(20,Math.sqrt(3*18/a)));});
 v[v.length-1]=6;for(let i=v.length-2;i>=0;i--)v[i]=Math.min(v[i],Math.sqrt(v[i+1]**2+5*(s[i+1]-s[i])));return v;};
const line=S=>{const L=[];S.forEach(([a,b,r,st])=>{const l=Math.hypot(b[0]-a[0],b[1]-a[1]),ux=(b[0]-a[0])/l,uz=(b[1]-a[1])/l,off=r.o?0:st.laneW/2;for(const p of [a,b]){const q=[p[0]-uz*off,p[1]+ux*off];const t=L.at(-1);if(!t||Math.hypot(t[0]-q[0],t[1]-q[1])>3)L.push(q);}});return L;};
const glb=(l)=>{const b=fs.readFileSync(new URL(`../../public/vehicles/saloon/${l}.glb`,import.meta.url));return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);};
await registerVehicleModel('saloon',{hero:glb('hero'),mid:glb('mid'),far:glb('far')}); const car=FLEET_CARS.find(c=>c.id==='saloon');
const wrap=a=>{while(a>Math.PI)a-=2*Math.PI;while(a<-Math.PI)a+=2*Math.PI;return a;};
function drive(name,L){const P=L.map(([x,z])=>[x-o.x,z-o.z]),V=plan(P),vc=new VehicleController(carSpec(car));const h0=Math.atan2(-(P[1][0]-P[0][0]),-(P[1][1]-P[0][1]));vc.reset(new THREE.Vector3(P[0][0],w.getGroundHeight(P[0][0],P[0][1])+.4,P[0][1]),h0);
 let seg=0,off=0,offAt='',hits=[],falls=0,t=0,last=0,done=false,len=0,stuck=0,top=0;for(let i=1;i<P.length;i++)len+=Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]);
 while(t<len/6+60&&!done){const x=vc.position.x,z=vc.position.z,y=vc.position.y,v=Math.abs(vc.speed);let best=1e9,bj=seg,bt=0;for(let j=Math.max(0,seg-1);j<Math.min(P.length-1,seg+8);j++){const a=P[j],b=P[j+1],dx=b[0]-a[0],dz=b[1]-a[1],u=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1))),d=Math.hypot(a[0]+dx*u-x,a[1]+dz*u-z);if(d<best){best=d;bj=j;bt=u;}}seg=bj;if(t>2&&best>off){off=best;offAt=`${Math.round(x+o.x)},${Math.round(z+o.z)}`;}
  let j=bj,u=bt,left=Math.max(6,.6*v),tx,tz;for(;;){const a=P[j],b=P[j+1],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,r=(1-u)*l;if(r>=left||j+2>=P.length){const q=Math.min(1,u+left/l);tx=a[0]+(b[0]-a[0])*q;tz=a[1]+(b[1]-a[1])*q;break;}left-=r;j++;u=0;}
  const e=wrap(Math.atan2(-(tx-x),-(tz-z))-vc.heading);const q0=Math.hypot(P[bj+1][0]-x,P[bj+1][1]-z);let vm=Math.min(V[bj]+.5,Math.sqrt(V[bj+1]**2+5*q0));if(Math.abs(e)>.5)vm=Math.min(vm,5);
  if(process.env.SLOW)vm=Math.min(vm,+process.env.SLOW);
  const c={throttle:v<vm?1:0,brake:v>vm+.7?.6:0,steer:Math.max(-1,Math.min(1,-e*2)),handbrake:false};
  for(let k=0;k<4;k++)vc.step(1/120,c,phys);t+=4/120;const v2=Math.abs(vc.speed);if(t>2&&last-v2>3&&hits.length<6){const B=[];w.colliders.query(x,z,3.5,B);hits.push(`${Math.round(x+o.x)},${Math.round(z+o.z)} h${y.toFixed(1)} v${last.toFixed(0)}>${v2.toFixed(0)} [${B.filter(b=>b.maxY>y+.2&&b.minY<y+1.5).slice(0,3).map(b=>`k${b.kind} ${(b.minX+o.x).toFixed(1)}..${(b.maxX+o.x).toFixed(1)},${(b.minZ+o.z).toFixed(1)}..${(b.maxZ+o.z).toFixed(1)} y${b.minY.toFixed(1)}..${b.maxY.toFixed(1)}`).join('; ')}]`);}last=v2;top=Math.max(top,v2);
  if(vc.position.y<w.getGroundHeight(vc.position.x,vc.position.z,vc.position.y+1)-1)falls++;if(v2<.5&&t>5){if((stuck+=4/120)>6)break;}else stuck=0;
  if(Math.hypot(P.at(-1)[0]-x,P.at(-1)[1]-z)<12&&seg>P.length-6)done=true;}
 log(`${done&&!hits.length&&!falls?'OK  ':'BAD '} ${name.padEnd(24)} ${(len/1000).toFixed(1)} km ${t.toFixed(0)} s top ${top.toFixed(0)} hits ${hits.length} ${hits.join(' | ')} falls ${falls} off ${off.toFixed(1)} at ${offAt} done ${done}${done?'':` stopped ${Math.round(vc.position.x+o.x)},${Math.round(vc.position.z+o.z)}`}`);return done&&!hits.length&&!falls;}
const from=nearest(550.4,-9.6); const T=starts.slice(1).map(s=>[s.name,s.p]).concat([['north edge Collins',[1351,-4480]],['north edge I-95',[-6968,-4470]],['north edge Biscayne',[-5140,-4480]],['west edge Dolphin',[-12960,-690]],['27th Avenue',[-10335,-1500]],['west edge Airport Exp.',[-10430,-3770]],['west edge SW 7th',[-10430,1343]],['west edge SW 8th',[-10430,1450]],['Coral Way',[-10300,2900]],['south edge US 1',[-8335,3550]],['south edge Rickenbacker',[-6300,3540]]]);
const only=process.argv[3]; const rev=process.argv[4]==='back'; for(const [n,p] of T){ if(only&&!new RegExp(only).test(n))continue; let S=null; for(const g of nearAny(...p)){ S=rev?route(g,from):route(from,g); if(S)break; } if(!S){log('NONE',n,'no road leads there');continue;} drive(n,line(S)); }
