// Use the city's existing southeastern trees, shrub clusters and grass cards.
// The small plants near the camera need no colliders or map download.
import * as THREE from 'three';
import { RBIT, roadStyle } from '@vibe/engine/world';
import { groundCover } from './ground-cover.js';
import { SegmentHash } from '@vibe/engine/physics';
import { gardenPaths } from '../../shared/architecture/gardens.js';
import { residencePlan } from '../../shared/architecture/residences.js';

// The road raster omits privately paved yards. Preserve their much narrower
// walkways in map coordinates, even when the building tile is out of view.
export function pathMask(sites) {
  const paths=new SegmentHash(24);
  for(const m of sites){
    if(m.setback<=.8||m.setback>=35)continue;
    const {x,z,nx,nz}=m;
    const put=(a,b,c,d,w)=>paths.add({
      ax:x+a*nz+b*nx,az:z-a*nx+b*nz,bx:x+c*nz+d*nx,bz:z-c*nx+d*nz,
      ha:0,hb:0,hw:w*.5,ext:.8,
    });
    if(m.campus) {
      if(m.setback<26)put(0,m.d/2,0,m.d/2+m.setback,3.1);
    } else {
      const {entry,floor,foot,garage}=residencePlan(m);
      gardenPaths(m,entry,foot??m.d/2+Math.ceil(floor/.175)*.305,put,garage);
    }
  }
  return pathSampler(paths.pack());
}

// Isolate the lookup from the builder's closures. In a shared scope the
// returned function can retain both the construction hash (via put) and
// the packed copy for all of Atlanta's footpaths and driveways.
function pathSampler(index) {
  let hit=false;
  const mark=()=>{hit=true};
  return (x,z,r)=>{
    hit=false;
    index.forEachNear(x,z,r,mark);
    return hit;
  };
}

function randomPair(x, z) {
  let state = Math.imul(x, 19540187) ^ Math.imul(z, 32222363);
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    let v = Math.imul(state ^ (state >>> 15), 0x2c1b3c6d);
    v = Math.imul(v ^ (v >>> 12), 0x297a2d39);
    return ((v ^ (v >>> 15)) >>> 0) / 4294967296;
  };
}

// The OSM tree hints supplied by the base map stop at the old boundary. Carry
// its verges out along the new routes. Props will reject occupied locations.
export function plantStreets(map, delta) {
  for (const [x,z,angle] of delta.vergeBeds || []) {
    const a = angle * Math.PI / 180, dx = Math.cos(a), dz = Math.sin(a);
    const rng = randomPair(Math.round(x*10), Math.round(z*10));
    for (const u of [-2.1,-.7,.7,2.1]) {
      const v = (rng()-.5)*.55;
      map.trees.push([x + u*dx - v*dz, z + u*dz + v*dx, 'shrub', .87 + rng()*.55, rng()*2*Math.PI]);
    }
  }
  const rnd = randomPair(892, 18);
  for (const road of delta.roads) {
    const express = road.c === 'motorway', local = road.c === 'residential';
    if (road.b || road.c.endsWith('_link') || road.c === 'trunk') continue;
    const st = roadStyle(road), step = express ? 9 : local ? 31 : 40;
    let remain = 4 + rnd() * step;
    for (let i = 1; i < road.p.length; i++) {
      const [x, z] = road.p[i-1], dx = road.p[i][0]-x, dz = road.p[i][1]-z;
      const l = Math.hypot(dx,dz);
      if (!l) continue;
      for (; remain < l; remain += step * (0.65 + rnd() * 0.74)) {
        if ((i === 1 && remain < 10) || (i === road.p.length-1 && l-remain < 10)) continue;
        const cluster = express ? rnd() < 0.54 ? 3 : 1 : 1;
        for (let j = 0; j < cluster; j++) {
          const side = express || rnd() < 0.5 ? 1 : -1;
          const setback = st.hw + (express ? 10 + rnd() * 22 : st.sidewalk + 3 + rnd() * 10);
          const u = remain + (j ? rnd()*12-6 : 0);
          const a = x + (u*dx - dz*side*setback)/l, b = z + (u*dz + dx*side*setback)/l;
          if (Math.hypot(a-11320,b+2600) > 350) map.trees.push([a,b,express ? 'wood' : 'garden']);
        }
      }
      remain -= l;
    }
  }
}

const exclude = RBIT.ROAD | RBIT.SERVICE | RBIT.BUILDING | RBIT.WATER | RBIT.SIDEWALK;
const tile = 8;
const woodland = (x,z) => (x-11391)**2 + (z+2622)**2 < 705**2;

// Small, uneven stands beyond the cut strip at the curb. Keep the roots
// and the outside of the whole shrub clear of roads and bridge landings.
// They use the existing hedge geometry and atlased leaves, in one draw.
function brushLayer(source,desk) {
  if (!source) return null;
  const cap=desk?730:260;
  const geo=new THREE.BufferGeometry();
  for (const [k,a] of Object.entries(source.geometry.attributes)) if(k!=='aTint')geo.setAttribute(k,a);
  geo.setIndex(source.geometry.index);
  const tint=new THREE.InstancedBufferAttribute(new Float32Array(4*cap),4);
  geo.setAttribute('aTint',tint);
  const mesh=new THREE.InstancedMesh(geo,source.material,cap);
  mesh.name='veg-understory';
  mesh.frustumCulled=false;
  mesh.receiveShadow=true;
  mesh.onBeforeRender=source.onBeforeRender;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  tint.setUsage(THREE.DynamicDrawUsage);
  mesh.count=0;
  return {mesh,cap,tint};
}

function brushPlot(i,j,ctx,places) {
  const {world:w,offset,groundAt}=ctx;
  const rnd=randomPair(i+7357,j-979), list=[];
  const x=(i+.22+rnd()*.56)*tile-offset.x, z=(j+.22+rnd()*.56)*tile-offset.z;
  const forest=woodland(x+offset.x,z+offset.z);
  const woods=w.verge.grassAt(x,z)==='rough';
  // The motorway verges are cut back close to the guardrail. Behind
  // that strip, plant a staggered line parallel to the nearest carriageway.
  let alongRoad=0, distance=11, freeway=false;
  w.net.segHash.forEachNear(x,z,11,(seg,t,lat,d)=>{
    if (d<seg.hw-.3 || d-seg.hw>=distance) return;
    distance=d-seg.hw;
    freeway=seg.hw>5.1;
    alongRoad=Math.atan2(seg.bz-seg.az,seg.bx-seg.ax);
  });
  const open=freeway&&distance<10;
  if(!forest&&!open&&(!woods||rnd()>.68))return list;
  if (!open&&w.raster.any(x,z,.8,exclude))return list;
  const elongated=open?alongRoad+.14*(rnd()-.5):rnd()*Math.PI;
  const c=Math.cos(elongated),s=Math.sin(elongated);
  const n=2+Math.floor(rnd()*(forest?8:open?9:5));
  let paved;
  const test=()=>{paved=true;};
  for (let k=0;k<n;k++) {
    const along=(open?8:5)*(k/n-.5), away=2.7*(rnd()-.5);
    const a=x+along*c+away*s, b=z+along*s-away*c;
    const tall=(forest ? .81 : .36)+rnd()*(forest ? 1.36 : open ? .81 : .62);
    const wide=tall*(.82+.48*rnd());
    if(!w.verge.grassAt(a,b)||w.raster.any(a,b,wide+.42,exclude))continue;
    paved=false;
    w.net.segHash.forEachNear(a,b,wide+.74,test);
    if(!paved)w.deckHash.forEachNear(a,b,wide+1.35,test);
    if(paved || places?.paved?.(a+offset.x,b+offset.z,wide) ||
       places?.shopApron?.(a+offset.x,b+offset.z,wide))continue;
    // The park and campus markers have their own planting. Keep taller
    // shrubs outside both the flower beds and the approach sightline.
    if (places && (places.occupies(a+offset.x,b+offset.z,wide) ||
        places.inSightline(a+offset.x,b+offset.z))) continue;
    const hue=rnd();
    list.push(a,groundAt(a,b)-.093*tall,b,rnd()*6.28,tall,wide,hue);
  }
  return list;
}

export function meadow(desk,places) {
  const radius = desk ? 37 : 25;
  const cap = desk ? 6500 : 2300;
  let mesh, ctx, brush, ground, lastX = Infinity, lastZ = Infinity;
  const cache = new Map(), p = new THREE.Vector3(), rot = new THREE.Quaternion();
  const up = new THREE.Vector3(0,1,0), scale = new THREE.Vector3(), m = new THREE.Matrix4();
  function plot(i, j) {
    const rnd = randomPair(i, j), spots = [];
    const { world: w, groundAt, offset } = ctx;
    const v = w.verge;
    let paved = false;
    const hitsRoad = () => { paved = true; };
    for (let k = 0; k < (desk ? 24 : 16); k++) {
      const x = (i+rnd())*tile-offset.x, z = (j+rnd())*tile-offset.z;
      const park = !!(w.raster.get(x,z) & RBIT.PARK);
      const grass = park ? 'mown' : v.grassAt(x, z);
      if (!grass || w.raster.any(x,z,0.62,exclude)) continue;
      const wild = grass === 'rough'||woodland(x+offset.x,z+offset.z);
      const patch = 0.5 + 0.22 * Math.sin(x*0.37+z*0.17) + 0.26 * Math.cos(z*0.64-x*0.31);
      if (!wild && rnd() > 0.16 + patch * 0.73) continue;
      const size = (wild ? 0.69 : park ? 0.19 : 0.23) * (0.65 + rnd()*0.92) * (0.7 + patch);
      const n = wild ? 4 : 3;
      for (let a = 0; a < n; a++) {
        const u = x + (rnd()-0.5)*0.84, t = z + (rnd()-0.5)*0.84;
        // Sink the dense root of each card into the ground. Only the
        // separate blades should be visible at the edge of a cluster.
        const h = size*(0.75+rnd()*0.85), yaw = rnd()*Math.PI*2;
        const width = 0.18 + rnd() * (wild ? 0.72 : 0.267);
        // Low bridge ends are paved even when the land raster under them is grass.
        // Check each scattered plant against both ribbons with room for swaying blades.
        paved = false;
        w.net.segHash.forEachNear(u, t, width, hitsRoad);
        if (!paved) w.deckHash.forEachNear(u, t, width + 0.5, hitsRoad); // deck includes the lip out to its barrier
        if (!paved && !places?.paved?.(u+offset.x,t+offset.z,width*.54) &&
            !places?.shopApron?.(u+offset.x,t+offset.z,width*.54))
          spots.push(u,groundAt(u,t)+(park ? 0.03 : 0)-h*0.165,t,yaw,h,width);
      }
    }
    return spots;
  }
  return {
    name: 'meadow',
    afterProps(c) {
      ctx = c;
      const source = c.world.props?.trees?.group?.getObjectByName('veg-grass');
      if (!source || !c.world.verge) return;
      brush=brushLayer(c.world.props.trees.group.getObjectByName('veg-shrub'),desk);
      if (brush)c.world.props.trees.group.add(brush.mesh);
      ground=groundCover(c,places,desk,tile,randomPair);
      c.world.props.trees.group.add(...ground.all);
      const geo = new THREE.BufferGeometry();
      for (const [id, attr] of Object.entries(source.geometry.attributes)) if (id !== 'aTint') geo.setAttribute(id, attr);
      geo.setIndex(source.geometry.index);
      const tint = new Float32Array(cap*4);
      for (let i = 0; i < cap; i++) tint.set([0.37,0.49,0.17,0.78],i*4);
      geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint,4));
      mesh = new THREE.InstancedMesh(geo, source.material, cap);
      mesh.name = 'veg-grass-verge'; mesh.frustumCulled = false; mesh.receiveShadow = true;
      mesh.onBeforeRender = source.onBeforeRender;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.count = 0;
      return mesh;
    },
    update(dt, camera) {
      if (!mesh || !camera || Math.hypot(camera.x-lastX,camera.z-lastZ) < 1.15) return;
      lastX = camera.x; lastZ = camera.z;
      const a = Math.floor((camera.x+ctx.offset.x)/tile), b = Math.floor((camera.z+ctx.offset.z)/tile);
      const span = Math.ceil(radius/tile)+1, used = new Set();
      let n = 0, count=0;
      ground.begin(camera);
      for (let i = a-span; i <= a+span; i++) for (let j = b-span; j <= b+span; j++) {
        const key = i*65536+j;
        used.add(key);
        if (!cache.has(key)) cache.set(key, {spots:plot(i,j), shrubs:brush&&brushPlot(i,j,ctx,places), cover:ground.plot(i,j)});
        const {spots,shrubs,cover} = cache.get(key);
        ground.put(cover,camera,radius);
        if (brush) for (let k=0;k<shrubs.length&&count<brush.cap;k+=7) {
          const x=shrubs[k], z=shrubs[k+2], d2=(x-camera.x)**2+(z-camera.z)**2;
          if(d2>=radius*radius)continue;
          const fade=THREE.MathUtils.smoothstep(radius-Math.sqrt(d2),0,11);
          const h=shrubs[k+4], w=shrubs[k+5], hue=shrubs[k+6];
          const height=Math.max(.005,fade*h);
          scale.set(w,height,w);
          m.compose(p.set(x,shrubs[k+1]-.55*h*(1.-fade),z),rot.setFromAxisAngle(up,shrubs[k+3]),scale);
          brush.mesh.setMatrixAt(count,m);
          brush.tint.setXYZW(count,.17+.32*hue,.29+.14*hue,.088+.071*hue,.82);
          count++;
        }
        for (let k = 0; k < spots.length && n < cap; k += 6) {
          const x = spots[k], z = spots[k+2], dsq = (x-camera.x)**2 + (z-camera.z)**2;
          if (dsq > radius*radius) continue;
          const fade = Math.min(1, (radius-Math.sqrt(dsq))/10);
          scale.set(spots[k+5],Math.max(0.001,spots[k+4]*fade),spots[k+5]);
          m.compose(p.set(x,spots[k+1],z), rot.setFromAxisAngle(up,spots[k+3]), scale);
          mesh.setMatrixAt(n++,m);
        }
      }
      for (const key of cache.keys()) if (!used.has(key)) cache.delete(key);
      ground.end();
      mesh.visible = n > 0; mesh.count = n;
      if (brush) {
        brush.mesh.count=count;
        brush.mesh.visible=count>0;
        if (count) {
          for (const attr of [brush.mesh.instanceMatrix,brush.tint]) {
            attr.clearUpdateRanges();
            attr.addUpdateRange(0,count*attr.itemSize);
            attr.needsUpdate=true;
          }
        }
      }
      if (n) {
        mesh.instanceMatrix.clearUpdateRanges(); mesh.instanceMatrix.addUpdateRange(0,n*16);
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
