// Broken granite benches along the loop. Plan in the map frame so changing
// the spawn never moves a rock. Leave the shoulders, junctions and the view
// to the north gate clear. The other districts don't pay for a terrain grid.
import { roadStyle } from '@vibe/engine/world';
import { SegmentHash } from '@vibe/engine/physics';

// The default two-way sections reserve 2.4 m for parked cars on each
// side. Keep those extra lanes off the loop, retaining its two 1.8 m
// cycle lanes. Any explicit width from a future road survey still wins.
export function parkProfile(r) {
  if (r.w || r.b || r.o || r.l!==2) return r;
  if (r.n==='North Gate Road') return {...r,w:7.2,sw:2.5};
  if (r.n==='Stone Mountain Park Loop') return {...r,w:10.2,sw:2.5};
  return r;
}

export function parkRoad(roads, places) {
  const sections = [], pavement = new SegmentHash(28);
  for (const r of roads) {
    if (r.b || !r.p.some(([x,z]) => Math.abs(x - 11391) < 910 && Math.abs(z + 2622) < 885)) continue;
    const st = roadStyle(parkProfile(r)), hw = st.hw + (st.sidewalk || 0);
    const gate = r.n === 'North Gate Road';
    if (gate || r.n === 'Stone Mountain Park Loop') sections.push({ pts:r.p, hw, gate });
    for (let j = 1; j < r.p.length; j++) {
      const [ax,az] = r.p[j-1], [bx,bz] = r.p[j];
      // Round end caps also protect a junction with a different road width.
      pavement.add({ax,az,bx,bz,hw,ext:Infinity});
    }
  }
  let seed = 7151;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  let paved;
  const hit = () => { paved = true; };
  function free(x,z,r) {
    if (places.occupies(x,z,r) || places.inSightline(x,z,r)) return false;
    paved = false;
    pavement.forEachNear(x,z,r+.5,hit);
    return !paved;
  }
  const ledges = [], beds = [];
  for (const {pts,hw,gate} of sections) {
    let s = 8 + rnd()*4;
    for (let j=1; j<pts.length; j++) {
      const [a,b]=pts[j-1], [c,d]=pts[j], len=Math.hypot(c-a,d-b);
      if (len < .01) continue;
      const u=(c-a)/len, v=(d-b)/len;
      for (;s<len;s+=3.7+rnd()*3.9) {
        const x=a+s*u, z=b+s*v;
        for (const side of [-1,1]) {
          // Runs of tall rock interspersed with low, open woodland.
          const outcrop=.51+.32*Math.sin(x*.045+z*.024+side*1.2)+.22*Math.cos(z*.091-x*.037+side);
          const exposed=gate && side<0 && z < -2951 && z > -3066;
          const ridge=exposed ? Math.max(.72,outcrop) : outcrop;
          const reach=(hw+5.3+rnd()*3.7)*side;
          if (ridge>.48 && rnd()>.09) {
            const yaw=Math.atan2(-v,u)+.62*(rnd()-.5);
            const r=2.1+1.75*rnd(), h=(1.74+2.48*rnd())*ridge;
            const px=x-v*reach, pz=z+u*reach;
            if (free(px,pz,1.12*r)) {
              ledges.push([px,pz,yaw,r,h,rnd()]);
              // A broken shelf in front of the main mass.
              const qx=px-1.75*u+side*1.95*v, qz=pz-1.75*v-side*1.95*u;
              if (free(qx,qz,r*.83)) ledges.push([qx,qz,yaw+.3,r*.71,h*(.32+.32*rnd()),rnd()]);
            }
          }
          if (rnd() > .55+.48*ridge) continue;
          const clump=2+Math.floor(rnd()*4), offset=hw+1.1+rnd()*9.2;
          for(let k=0;k<clump;k++) {
            const start=4.9*(k/clump-.5), set=side*(offset+(rnd()-.5)*3.4);
            const px=x+start*u-set*v, pz=z+start*v+set*u;
            const height=.58+rnd()*1.18;
            if (free(px,pz,height)) beds.push([px,pz,'shrub',height,rnd()*Math.PI*2]);
          }
        }
      }
      s-=len;
    }
  }
  return {ledges,beds};
}

// The main stone and its split shelf share one low-poly shape. A shallow
// three-part collision hull follows its long axis instead of boxing in the
// grass off its corners. Cull only the graphics when far away.
export function buildLedges(banks, ctx, valid) {
  const {offset,colliders,groundAt}=ctx;
  const result=[];
  const found=[];
  for (const [a,b,yaw,r,h,hue] of banks) {
    const x=a-offset.x, z=b-offset.z;
    if (!valid(x,z,1.08*r,true)) continue;
    const y=groundAt(x,z);
    // Allow overlap within one natural bank. Never engulf a tree or sign.
    if (colliders.query(x,z,.70*r,found).some(b=>b.kind===2||b.kind===3)) continue;
    const co=Math.cos(yaw), si=Math.sin(yaw);
    for (let j=-1;j<=1;j++) {
      const u=x+j*.52*r*co, v=z-j*.52*r*si;
      const rx=r*(.27*Math.abs(co)+(j?.36:.49)*Math.abs(si));
      const rz=r*(.27*Math.abs(si)+(j?.36:.49)*Math.abs(co));
      colliders.add(u-rx,y-.5,u+rx,y+h*(j?.65:.8),v-rz,v+rz,1);
    }
    result.push(x,y-.09,z,yaw,r,h,hue);
  }
  return new Float32Array(result);
}
