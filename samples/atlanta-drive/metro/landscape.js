// Use the city's existing southeastern trees, shrub clusters and grass cards.
// The small plants near the camera need no colliders or map download.
import * as THREE from 'three';
import { RBIT, roadStyle } from '@vibe/engine/world';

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
export function meadow(desk) {
  const radius = desk ? 31 : 20;
  const cap = desk ? 5700 : 1700;
  let mesh, ctx, lastX = Infinity, lastZ = Infinity;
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
      const wild = grass === 'rough';
      const patch = 0.5 + 0.22 * Math.sin(x*0.37+z*0.17) + 0.26 * Math.cos(z*0.64-x*0.31);
      if (!wild && rnd() > 0.16 + patch * 0.73) continue;
      const size = (wild ? 0.42 : park ? 0.13 : 0.18) * (0.65 + rnd()*0.92) * (0.7 + patch);
      const n = wild ? 4 : 3;
      for (let a = 0; a < n; a++) {
        const u = x + (rnd()-0.5)*0.84, t = z + (rnd()-0.5)*0.84;
        // Sink the dense root of each card into the ground. Only the
        // separate blades should be visible at the edge of a cluster.
        const h = size*(0.75+rnd()*0.85), yaw = rnd()*Math.PI*2;
        const width = 0.145 + rnd() * (wild ? 0.58 : 0.215);
        // Low bridge ends are paved even when the land raster under them is grass.
        // Check each scattered plant against both ribbons with room for swaying blades.
        paved = false;
        w.net.segHash.forEachNear(u, t, width, hitsRoad);
        if (!paved) w.deckHash.forEachNear(u, t, width + 0.5, hitsRoad); // deck includes the lip out to its barrier
        if (!paved) spots.push(u,groundAt(u,t)+(park ? 0.03 : 0)-h*0.165,t,yaw,h,width);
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
      const geo = new THREE.BufferGeometry();
      for (const [id, attr] of Object.entries(source.geometry.attributes)) if (id !== 'aTint') geo.setAttribute(id, attr);
      geo.setIndex(source.geometry.index);
      const tint = new Float32Array(cap*4);
      for (let i = 0; i < cap; i++) tint.set([0.61,0.82,0.235,0.7],i*4);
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
      const span = Math.ceil(radius/tile), used = new Set();
      let n = 0;
      for (let i = a-span; i <= a+span; i++) for (let j = b-span; j <= b+span; j++) {
        const key = i*65536+j;
        used.add(key);
        if (!cache.has(key)) cache.set(key, plot(i,j));
        const spots = cache.get(key);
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
      mesh.visible = n > 0; mesh.count = n;
      if (n) {
        mesh.instanceMatrix.clearUpdateRanges(); mesh.instanceMatrix.addUpdateRange(0,n*16);
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
