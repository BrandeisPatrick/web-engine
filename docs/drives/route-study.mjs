// Study for the plan (not game code): the 12 drives' first routes on the baked maps, length, box, bridges, one-way legal.
//   node docs/drives/route-study.mjs docs/drives/routes.json [city]   (writes routes-<city>.json beside it: do not commit those)
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readMetro } from '../../samples/atlanta-drive/tools/maps.mjs';
const P=new URL('../../samples/public/', import.meta.url).pathname;
export function city(c){ const m=JSON.parse(fs.readFileSync(P+c+'/map/city.json'));
  if(c==='atlanta'){ const d=readMetro(); for(const k of ['roads','parks','water','buildings','signals','starts','plots','trees','lamps']) if(d[k]) m[k]=(m[k]||[]).concat(d[k]); m.bounds=d.bounds; m.charted=d.charted; }
  return m; }
const len=p=>{let s=0;for(let i=1;i<p.length;i++)s+=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);return s};

const drive=/^(motorway|trunk|primary|secondary|tertiary)(_link)?$|^(unclassified|residential|living_street|road)$/;
export function graph(m,fix){ const nodes=new Map(),edges=[]; for(const r of m.roads){ if(!drive.test(r.c)||r.filler)continue; const one=fix&&fix(r)?0:!!r.o;
  for(let i=1;i<r.p.length;i++){const a=r.p[i-1].join(),b=r.p[i].join(); const L=Math.hypot(r.p[i][0]-r.p[i-1][0],r.p[i][1]-r.p[i-1][1]); if(L<.05)continue;
   const add=(u,v,p,q)=>{const e={u,v,p,q,L,r,i:edges.length};edges.push(e);(nodes.get(u)||nodes.set(u,[]).get(u)).push(e);if(!nodes.has(v))nodes.set(v,[]);}; add(a,b,r.p[i-1],r.p[i]); if(!one)add(b,a,r.p[i],r.p[i-1]); } } return {nodes,edges}; }
export function plan(g,vias,names){ const snap=([n,x,z],dir)=>{let best,bd=1e9;for(const e of g.edges){ if(n&&e.r.n!==n&&!(n[0]==='~'&&(e.r.n||'').includes(n.slice(1))))continue; const mx=(e.p[0]+e.q[0])/2,mz=(e.p[1]+e.q[1])/2; let d=Math.hypot(mx-x,mz-z); if(dir){const c=((e.q[0]-e.p[0])*dir[0]+(e.q[1]-e.p[1])*dir[1])/e.L/Math.hypot(...dir); d+=c<0?400:(1-c)*60;} if(d<bd){bd=d;best=e;}} return best;};
 const snaps=vias.map((v,i)=>{const n=vias[i+1]||v,p=vias[i+1]?v:vias[i-1];return snap(v,v[3]||[n[1]-p[1],n[2]-p[2]]);});
 let out=[snaps[0]];
 for(let k=1;k<snaps.length;k++){ const s=snaps[k-1],t=snaps[k]; if(s===t)continue; const D=new Map([[s.i,0]]),prev=new Map(); const H=[[0,s]]; let ok=false; const push=(x)=>{H.push(x);let i=H.length-1;while(i>0){const p=(i-1)>>1;if(H[p][0]<=H[i][0])break;[H[p],H[i]]=[H[i],H[p]];i=p;}}; const pop=()=>{const r=H[0],l=H.pop();if(H.length){H[0]=l;let i=0;for(;;){let c=2*i+1;if(c>=H.length)break;if(c+1<H.length&&H[c+1][0]<H[c][0])c++;if(H[i][0]<=H[c][0])break;[H[c],H[i]]=[H[i],H[c]];i=c;}}return r;};
  while(H.length){const [d,e]=pop(); if(d>D.get(e.i))continue; if(e===t){ok=true;break;} for(const f of g.nodes.get(e.v)){ if(f.v===e.u)continue; const w=f.L*(names&&!names.some(n=>(f.r.n||'').includes(n))?5:1)+(f.r.n!==e.r.n?12:0); const nd=d+w; if(nd<(D.get(f.i)??1e12)){D.set(f.i,nd);prev.set(f.i,e);push([nd,f]);} } }
  if(!ok) return {fail:`leg ${k} ${vias[k-1][0]} -> ${vias[k][0]}`}; const seg=[]; for(let e=t;e!==s;e=prev.get(e.i))seg.push(e); out.push(...seg.reverse()); }
 const path=[out[0].p,...out.map(e=>e.q)]; let L=0; const nm=[]; let br=0,fw=0,sharp=0; for(let i=0;i<out.length;i++){const e=out[i];L+=e.L;if(e.r.b)br+=e.L;if(e.r.c.startsWith('motorway'))fw+=e.L; if(nm.at(-1)?.[0]!==(e.r.n||'('+e.r.c+')'))nm.push([e.r.n||'('+e.r.c+')',0]);nm.at(-1)[1]+=e.L; if(i){const a=out[i-1];const t=Math.abs(Math.atan2((a.q[0]-a.p[0])*(e.q[1]-e.p[1])-(a.q[1]-a.p[1])*(e.q[0]-e.p[0]),(a.q[0]-a.p[0])*(e.q[0]-e.p[0])+(a.q[1]-a.p[1])*(e.q[1]-e.p[1])));if(t>1.9)sharp++;}}
 const xs=path.map(p=>p[0]),zs=path.map(p=>p[1]); return {path,L,br,fw,sharp,names:nm.map(([n,l])=>`${n} ${Math.round(l)}`),box:[Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs)].map(Math.round)}; }
if(process.argv[1]===fileURLToPath(import.meta.url) && process.argv[2]){ const defs=JSON.parse(fs.readFileSync(process.argv[2],'utf8')); const only=process.argv[3]; const cities=[...new Set(defs.map(d=>d.city))].filter(c=>!only||c===only);
 for(const c of cities){ const m=city(c); const g=graph(m,c==='miami'?(r=>r.n==='Ocean Drive'):null); const res=[]; for(const d of defs.filter(d=>d.city===c)){ const r=plan(g,d.via,d.names); if(r.fail){console.log('FAIL',d.id,r.fail);continue;} const [a,b,cx,dz]=r.box; const cnt=(R)=>{const x=(a+cx)/2,z=(b+dz)/2;return m.roads.filter(q=>q.p.some(p=>Math.abs(p[0]-x)<R&&Math.abs(p[1]-z)<R)).length;};
   console.log(`${d.id}: ${(r.L/1000).toFixed(2)} km, box ${cx-a}x${dz-b}, bridge ${Math.round(r.br)}, fwy ${Math.round(r.fw)}, sharp ${r.sharp}, roads in 2100: ${cnt(2100)}\n    ${r.names.join(' > ')}`); res.push({...d,...r}); }
  fs.writeFileSync(process.argv[2].replace('.json',`-${c}.json`),JSON.stringify(res)); } }
