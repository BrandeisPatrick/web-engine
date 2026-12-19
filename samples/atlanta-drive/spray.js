// Tire spray samples the broad depressions in road-surface.js. Work in
// absolute map metres like the road shader. Match its single-precision hash
// and omit only the fine grain, repairs and lane paint from this estimate.
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, Vector3, Vector4 } from 'three';
import { ParticleSystem } from '@vibe/engine/render';

const fract = x => x - Math.floor(x);
const f = Math.fround;
const fade = x => x*x*(3-2*x);
const saturate = x => Math.max(0,Math.min(1,x));
const mix = (a,b,t) => a + (b-a)*t;
function grain(i,j) {
  const x=fract(f(i*f(.1031))), y=fract(f(j*f(.0973))), z=fract(f(i*f(.1099)));
  const d=f(f(f(x*f(y+f(33.33)))+f(y*f(z+f(33.33)))) + f(z*f(x+f(33.33))));
  return fract(f(f(f(x+d)+f(y+d))*f(z+d)));
}
function noise(x,z) {
  const i=Math.floor(x), j=Math.floor(z), u=fade(x-i), v=fade(z-j);
  return mix(mix(grain(i,j),grain(i+1,j),u),mix(grain(i,j+1),grain(i+1,j+1),u),v);
}

export function waterAt(x,z,film) {
  if (film <= 0) return 0;
  const u=.8*x+.6*z, v=-.6*x+.8*z;
  const level=.34*noise(u*.137,v*.137) + .36*noise(x*.54,z*.54) + .19*noise(u*1.32,v*1.32)+.055;
  const bank=.561+.41*(1-film);
  return film*(.085+.915*fade(saturate((level-bank+.114)/.204)));
}

// One small filtered spray pattern reused by every drop. The engine stretches
// it along the flight direction. A scatter of broken filaments merges into a
// thin veil as it recedes, without a separate draw for every bead of water.
function mist() {
  const n=128, mask=new Uint8Array(n*n*4).fill(255);
  let state=173;
  const random=()=>((state=Math.imul(1664525,state)+1013904223|0)>>>0)/4294967296;
  for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
    const u=(x+.5)/64-1, v=(y+.5)/64-1;
    mask[4*(y*n+x)+3]=44*saturate(1-u*u-v*v)**2*(.56+.44*random());
  }
  for (let j=0;j<184;j++) {
    const y0=64+(random()+random()-1)*53;
    const x0=9+random()*98, length=1.5+random()**2*29;
    const slope=(64-y0)*.004+(random()-.5)*.22;
    const gain=72+182*random(), radius=.62+random()*1.13;
    for (let x=Math.ceil(x0);x<x0+length&&x<126;x++) {
      const y=y0+slope*(x-x0), t=(x-x0)/length;
      for (let i=Math.floor(y-2);i<y+2;i++) {
        if (i<2 || i>=126) continue;
        const k=4*(i*n+x)+3;
        const a=saturate(1-Math.abs(i-y)/radius)*4*t*(1-t);
        mask[k]=Math.max(mask[k],Math.round(gain*a));
      }
    }
  }
  const map=new DataTexture(mask,n,n);
  map.name='Atlanta · mist';
  map.generateMipmaps=map.needsUpdate=true;
  map.magFilter=LinearFilter;
  map.minFilter=LinearMipmapLinearFilter;
  return map;
}

// A short history of the two rear contact patches in street coordinates.
// The head follows the wheel. The remaining points stay fixed while the
// water closes behind the tire. W is the age in seconds, or -1 for a gap.
export const PRINTS = 8;
function waterTracks() {
  const points=Array.from({length:2*PRINTS},()=>new Vector4(0,0,0,-1));
  const patch=new Vector3(), bounds=new Vector4(1,1,-1,-1);
  function clear() {
    for(const p of points)p.w=-1;
    bounds.set(1,1,-1,-1);
  }
  function append(i) {
    for(let k=i+PRINTS-1;k>i;k--)points[k].copy(points[k-1]);
  }
  function update(wheels, matrix, speed, dt) {
    for(const p of points) if(p.w>=0) {
      p.w+=dt;
      if(p.w>=1.65)p.w=-1;
    }
    for(const w of wheels) {
      if (w.z<=0) continue;
      const i=w.x<0?0:PRINTS;
      const a=points[i], b=points[i+1];
      if(!w.contact || w.tag!=='asphalt' || speed<1.3) {
        // Leave a gap when crossing a verge, taking off or stopping.
        if(a.w>=0) { append(i); a.w=-1; }
        continue;
      }
      patch.set(w.x,w.y,w.z).applyMatrix4(matrix);
      const dx=patch.x-b.x, dz=patch.z-b.z;
      if(a.w<0 || b.w<0 || dx*dx+dz*dz>1.21)append(i);
      a.set(patch.x,patch.y,patch.z,0);
    }
    // Only shade the small part of the road covered by a fresh print.
    let x0=1e6,z0=1e6,x1=-1e6,z1=-1e6;
    for(const p of points) if(p.w>=0) {
      x0=Math.min(x0,p.x); z0=Math.min(z0,p.z);
      x1=Math.max(x1,p.x); z1=Math.max(z1,p.z);
    }
    bounds.set(x0-.66,z0-.66,x1+.66,z1+.66);
  }
  return {points,bounds,update,clear,get active(){return bounds.x<=bounds.z;}};
}

export function tireSpray({ world, scene, desk }, film) {
  const tracks=waterTracks();
  const sprite=mist();
  const drops=new ParticleSystem({
    max:desk ? 460 : 208, map:sprite, name:'Atlanta · tire spray', blending:'normal',
    streak:.016, gravity:9.81, drag:2.1, fadeIn:.018, spin:0,
  });
  scene.add(drops.mesh);
  const tail=new Vector3(), p=new Vector3(), side=new Vector3();
  const old=Array.from({length:4},()=>new Vector3());
  const pending=new Float32Array(4);
  let car,seed=71;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296;
  function reset() {
    car=null;
    tracks.clear();
    pending.fill(0);
    drops.clear();
  }
  function update(dt,player) {
    const body=player?.root, vc=player?.vc;
    if (!body?.visible || !vc?.wheels || !film.value) { reset(); return; }
    // A reset or district jump can move several kilometres in a frame.
    const moved=tail.distanceToSquared(body.position);
    tail.copy(body.position);
    body.updateWorldMatrix(true,false);
    const matrix=body.matrixWorld;
    if (car!==player || moved>100) {
      reset();
      car=player;
      for (const [i,w] of vc.wheels.entries()) old[i].set(w.x,w.y,w.z).applyMatrix4(matrix);
      return;
    }
    if (!(dt>0)) return;
    tracks.update(vc.wheels,matrix,vc.speed,dt);
    const speed=vc.speed, strength=fade(saturate((speed-4)/18));
    const v=vc.velocity, { atmo,offset }=world;
    const day=1-atmo.darkness;
    const sun=Math.max(0,(atmo.sunDir.x*v.x+atmo.sunDir.z*v.z)/Math.max(speed,.1));
    const light=.056+day*(.37+sun**4*.94);
    side.setFromMatrixColumn(matrix,0);
    for (let i=0;i<vc.wheels.length;i++) {
      const w=vc.wheels[i], prev=old[i];
      p.set(w.x,w.y+.045,w.z).applyMatrix4(matrix);
      const distance=prev.distanceTo(p);
      if (strength>0 && distance>0 && distance<9 && w.contact && w.tag==='asphalt') {
        const water=waterAt(p.x+offset.x,p.z+offset.z,film.value);
        // Spend the same number of droplets per metre at 30 Hz and 60 Hz.
        // Interpolate along the tire path, so a frame never prints one clump.
        const rate=(desk?13:6)*(.32+.68*water)*strength;
        const rear=w.z>0;
        const red=rear ? (1-day)*(.052+.16*(player.visual?.lamps.brake||0)) : 0;
        const count=pending[i]+distance*rate;
        for (let j=1;j<=count && drops.count<drops.max;j++) {
          const t=(j-pending[i])/(distance*rate);
          const fine=random()<.52;
          const wind=.25+random()*.43;
          const kick=Math.sign(w.x)*(.52+2.49*random())*(.48+.52*strength);
          const y=(.49+random()*2.4)*(.49+.51*strength);
          const size=.68+.56*random();
          const gain=Math.sqrt(water)*(.39+.61*strength)*(rear?1:.61);
          const dx=v.x*wind+side.x*kick, dy=v.y*wind+y, dz=v.z*wind+side.z*kick;
          drops.spawn(mix(prev.x,p.x,t)+side.x*kick*.054-dx*dt*t,
            mix(prev.y,p.y,t)+.054*random()-dy*dt*t, mix(prev.z,p.z,t)+side.z*kick*.054-dz*dt*t,
            dx,dy,dz,(.135+.065*y)*size,(fine ? .086 : .2)*size,(fine ? .3 : 1.12)*size,
            (fine ? .55 : .21)*gain, light*.94+red,light*.96,light,light*.76,light*.8,light*.9);
        }
        pending[i]=count-Math.floor(count);
      } else pending[i]=0;
      prev.copy(p);
    }
    if (drops.count) {
      drops.update(dt);
      // Streaks trail in the camera's frame. The simulated velocities
      // stay in world space, even under acceleration or on a bridge.
      const a=drops.aVel.array;
      for (let i=0;i<drops.count*3;i+=3) {
        a[i]-=v.x; a[i+1]-=v.y; a[i+2]-=v.z;
      }
    }
  }
  return { update,reset,drops,tracks,dispose(){scene.remove(drops.mesh);drops.dispose();sprite.dispose();} };
}
