// Atlanta's local lighting is derived from the existing city instances.
// Exercise both the rolling shade texture and the separate reflection view
// without requiring a GPU. atlanta-city.mjs covers the running browser.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ColliderGrid } from '../src/physics/spatial.js';
import { sheet, streetField, streetLight } from '../samples/atlanta-drive/street-field.js';
import { glazing } from '../samples/atlanta-drive/glazing.js';
import { panorama } from '../samples/atlanta-drive/panorama.js';
import { PRINTS, tireSpray, waterAt } from '../samples/atlanta-drive/spray.js';
import { graniteDome } from '../samples/atlanta-drive/metro/mountain.js';
import { existsSync, readFileSync } from 'node:fs';
import { registerVehicleModel } from '../src/world/VehicleModel.js';
import { makeVehicleParts } from '../src/world/Vehicles.js';
import { finishCar } from '../samples/atlanta-drive/coachwork.js';

// Build all four fitted bodies and compare the original index and attribute
// ranges. The game draws them through one instanced mesh including its
// independent rolling brake value. A second call must do nothing.
for(const [id,type] of [['v8-coupe','coupe'],['pickup-crew','pickup-crew'],['crossover','crossover'],['saloon','saloon']]){
  const path='../samples/public/vehicles/'+type+'/';
  const data=name=>{
    const a=readFileSync(new URL(path+name+'.glb',import.meta.url));
    return a.buffer.slice(a.byteOffset,a.byteOffset+a.byteLength);
  };
  await registerVehicleModel(type,{hero:data('hero'),...(existsSync(new URL(path+'player.glb',import.meta.url))?{player:data('player')}:{})});
  const g=makeVehicleParts(type,{lod:'player'}).body;
  const b=new THREE.InstancedMesh(g,new THREE.MeshStandardMaterial(),1);
  const p={def:{id},visual:{body:b}};
  const initIndex=g.index.array.slice();
  const attrs={...g.attributes};
  const brake=new THREE.InstancedBufferAttribute(new Float32Array([.43]),1);
  g.setAttribute('aBrake',brake);
  finishCar(p);
  const count=g.attributes.position.count;
  assert.equal(g.getAttribute('aBrake'),brake);
  for(const [name,before]of Object.entries(attrs)){
    assert.equal(g.attributes[name].count,count);
    assert.deepEqual(g.attributes[name].array.slice(0,before.array.length),before.array);
    assert.ok(g.attributes[name].array.every(Number.isFinite));
  }
  assert.deepEqual(g.index.array.slice(0,initIndex.length),initIndex);
  const triangles=(g.index.count-initIndex.length)/3;
  assert.ok(triangles>0&&triangles<4000,id+' trim, '+triangles+' triangles');
  assert.ok(g.index.array.every(i=>i<count));
  const idx=g.index;
  finishCar(p);assert.equal(g.index,idx);
  assert.ok(b.boundingSphere.radius>0&&Number.isFinite(b.boundingSphere.radius));
}
console.log('PASS all four cars use their original body mesh with bounded new details and working brake attributes');

{
  const set={facade:new THREE.MeshPhysicalMaterial(), windows:new THREE.MeshPhysicalMaterial(),
    relief:new THREE.MeshPhysicalMaterial()};
  const world={atmo:{sunDir:new THREE.Vector3(0,1,0)},colliders:new ColliderGrid(),
    mat:{facade:set.facade,facadeWin:set.windows,facadeSet:set}};
  // Match the real order of the two material hooks. Reapplying the finish
  // must not compound the light or request another texture.
  glazing(set);
  const lighting=streetLight({world,camera:{position:new THREE.Vector3()},S:{atl:{treeShadows:true}}});
  const hooks=Object.values(set).map(m=>m.onBeforeCompile);
  glazing(set);
  assert.deepEqual(Object.values(set).map(m=>m.onBeforeCompile),hooks);
  lighting.update();
  for(const mat of Object.values(set)){
    const shader={uniforms:{},fragmentShader:'#include <common>\ndiffuseColor.rgb *= fCol;\n#include <lights_fragment_end>'};
    mat.onBeforeCompile(shader);
    const maps=Object.values(shader.uniforms).filter(u=>u.value?.isTexture);
    assert.deepEqual(maps,[lighting.uniforms.uAtlBlock]);
    assert.equal(shader.uniforms.uAtlCentre,lighting.uniforms.uAtlCentre);
    assert.equal(shader.fragmentShader.split('uniform sampler2D').length,2);
    assert.ok(shader.fragmentShader.includes('#define ATL_WINDOW_FIELD'));
    mat.dispose();
  }
  lighting.dispose();
  console.log('PASS office glass and wall shading use one live street texture on every facade material');
}

{
  const grid = new ColliderGrid();
  grid.add(-9, 0, -2, 27, 7, 20, 1); // house
  grid.add(4, -.25, 4.52, 5, 1, 1.52, 2); // tree
  grid.add(9, -.2, 9.45, 8, 13, 13.45, 3); // mast
  grid.add(23, 6, 32, 13, -4, 2, 1); // above the street
  const f = streetField();
  const cell = (x,z) => {
    const i = Math.floor(2*(x-f.centre.x)) + 256, j = Math.floor(2*(z-f.centre.y)) + 256;
    return Array.from(f.data.subarray(4*(j*512+i), 4*(j*512+i+1)));
  };
  assert.ok(f.update(grid, 0, 0));
  const origin = f.data.slice();
  assert.ok(cell(-6,13)[0]>158 && cell(-6,13)[2]===255);
  assert.ok(cell(4.25,1.25)[1]>cell(7.5,1.25)[1] && cell(4.25,1.25)[2]>225);
  assert.ok(cell(4.25,1.25)[3]>cell(7.5,1.25)[3] && cell(9.25,13.25)[3]===0,'only tree crowns store a height');
  assert.ok(cell(9.25,13.25)[2]>175);
  assert.deepEqual(cell(26,0),[0,0,0,0]);
  assert.equal(f.update(grid, 18, 12),false,'no texture upload within a block');
  const samples=[];
  for(let x=-48;x<=48;x+=.5)for(let z=-40;z<48;z+=.5)samples.push(cell(x,z));
  assert.ok(f.update(grid, 25,-25));
  assert.equal(f.centre.x%32,0);
  let i=0;
  for(let x=-48;x<=48;x+=.5)for(let z=-40;z<48;z+=.5)assert.deepEqual(cell(x,z),samples[i++]);
  assert.ok(f.update(grid, 6200,-1730));
  assert.equal(f.data.some(Boolean),false,'no stale shadows after travel');
  assert.ok(f.update(grid, 0, 0));
  assert.deepEqual(f.data,origin);
  console.log('PASS street shade remains fixed on the world through a grid shift and a district jump');
  // on a hill: the same shade as on the flat, and the street's height in the shader within a hand of the ground
  const hill = (x, z) => 60 + .05*x - .03*z + 6*Math.sin(x/90)*Math.cos(z/110), high = new ColliderGrid(), h = streetField();
  for (const [x0, y0, x1, y1, z0, z1, kind] of [[-9,0,-2,27,7,20,1],[4,-.25,4.52,5,1,1.52,2],[9,-.2,9.45,8,13,13.45,3],[23,6,32,13,-4,2,1]]) {
    const g = hill((x0+x1)/2, (z0+z1)/2); high.add(x0, y0+g, x1, y1+g, z0, z1, kind);
  }
  assert.ok(h.update(high, 0, 0, hill));
  assert.ok(h.data.every((v, k) => Math.abs(v-origin[k]) <= 1), 'the shade does not depend on the height of the hill');
  const slope = new THREE.Vector3(), bend = new THREE.Vector3();
  sheet(hill, 32, -64, [slope, bend]);
  for (let x=-40;x<=40;x+=8)for(let z=-40;z<=40;z+=8) {
    const y = slope.x+slope.y*x+slope.z*z+bend.x*x*x+bend.y*x*z+bend.z*z*z;
    assert.ok(Math.abs(y-hill(32+x,-64+z))<.45,'the fitted street is off the ground');
  }
  console.log('PASS street shade follows the hills');
}

{
  const source = new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial(),2);
  source.setMatrixAt(0,new THREE.Matrix4().makeTranslation(10,0,15));
  source.setMatrixAt(1,new THREE.Matrix4().makeTranslation(721,0,503));
  source.setColorAt(0,new THREE.Color(0x912844));
  source.setColorAt(1,new THREE.Color(0xddddee));
  source.computeBoundingSphere();
  // Loaded tiles hide their skyline stand-ins. These still need to appear
  // in the car even when the main view is looking away from them.
  source.userData.full = source.instanceMatrix.array.slice();
  source.instanceMatrix.array.fill(0);
  const world={ group:new THREE.Group(), farBuildings:{meshes:[source]},
    atmo:{version:1,darkness:0,sunDir:new THREE.Vector3(0,1,0)} };
  const previous={}, saved=new THREE.Color(0x123456);
  let draws=0;
  const renderer={
    target:previous,autoClear:false,alpha:.73,colour:saved.clone(),info:{render:{calls:0,triangles:0}},
    getClearAlpha(){return this.alpha;}, getClearColor(c){return c.copy(this.colour);},
    setClearColor(c,a){this.colour.set(c);this.alpha=a;},
    getRenderTarget(){return this.target;},getActiveCubeFace(){return 0;},getActiveMipmapLevel(){return 0;},
    setRenderTarget(t){this.target=t;},
    render(scene){
      draws++;
      assert.ok(this.target!==previous && this.alpha===0 && this.autoClear);
      assert.equal(scene.children[0].count,1);
      this.info.render.calls++;
    },
  };
  const probe=panorama({world,renderer,desk:true});
  const pos=new THREE.Vector3(0,1.2,0);
  const draw=renderer.render;
  renderer.render=()=>{};
  probe.update(pos);
  assert.equal(probe.stats.calls,0);
  renderer.render=draw;
  probe.update(pos);
  assert.equal(draws,1,'compile-only passes must not replace the first real draw');
  assert.equal(probe.items[0].mesh.instanceMatrix.getX(0),1);
  assert.equal(probe.items[0].mesh.instanceMatrix.array[12],10);
  probe.update(pos);
  assert.equal(draws,1,'reuse a parked reflection');
  world.atmo.version++;
  probe.update(pos);
  assert.equal(draws,2,'refresh on hour change');
  probe.update(pos.set(736,1.4,500));
  assert.equal(probe.items[0].mesh.instanceMatrix.array[12],721);
  assert.equal(probe.stats.calls,1);
  renderer.render=()=>{throw new Error('aborted draw');};
  assert.throws(()=>probe.update(pos.set(720,1.4,500)),/aborted draw/);
  assert.equal(renderer.target,previous);
  assert.equal(renderer.autoClear,false);
  assert.equal(renderer.alpha,.73);
  assert.ok(renderer.colour.equals(saved));
  assert.equal(source.instanceMatrix.array.some(Boolean),false);
  probe.dispose();
  console.log('PASS probe sees hidden skyline instances, refreshes on travel and restores the render target');
}

{
  const offset={x:2946.38,z:-5341.98};
  const scene=new THREE.Scene(), world={offset,atmo:{sunDir:new THREE.Vector3(1,0,0),darkness:0}};
  const root=new THREE.Object3D();
  const wheels=[[-1,-1],[1,-1],[-1,1],[1,1]].map(([x,z])=>({x,y:0,z,tag:'asphalt',contact:true}));
  const player={root,vc:{wheels,speed:28,velocity:new THREE.Vector3(0,0,-28)}};
  const film={value:0};
  let wet=0, dry=0, range=0;
  for(let i=-200;i<=200;i++){
    const x=offset.x+i*.17, z=offset.z+i*.32;
    const puddle=waterAt(x,z,1),damp=waterAt(x,z,.82);
    assert.ok(puddle>=damp && damp>=0 && puddle<=1);
    assert.equal(waterAt(x,z,0),0);
    range=Math.max(range,puddle);
    wet+=puddle;
    dry+=damp;
  }
  assert.ok(wet>dry && range>.9);
  for(const desk of [true,false]) {
    const spray=tireSpray({scene,world,desk},film);
    const advance=(frames=12)=>{
      for(let i=0;i<frames;i++){
        root.position.addScaledVector(player.vc.velocity,1/30);
        spray.update(1/30,player);
      }
    };
    advance();
    assert.equal(spray.drops.count,0,'dry pavement');
    const {tracks}=spray;
    assert.ok(!tracks.active);
    film.value=1;
    advance(30);
    assert.ok(spray.drops.count>0 && spray.drops.count<spray.drops.max);
    assert.ok(spray.drops.p.every(Number.isFinite));
    assert.ok(tracks.active);
    assert.equal(tracks.points.length,2*PRINTS);
    for (const [i,side] of [[0,-1],[PRINTS,1]]) {
      const end=tracks.points[i];
      assert.equal(end.x,root.position.x+side);
      assert.equal(end.z,root.position.z+1);
      assert.equal(end.w,0);
      for (const p of tracks.points.slice(i,i+PRINTS)) {
        assert.ok(p.x>=tracks.bounds.x && p.x<=tracks.bounds.z);
        assert.ok(p.z>=tracks.bounds.y && p.z<=tracks.bounds.w);
      }
    }
    const prior=tracks.points[0].clone();
    for(const w of wheels)w.contact=false;
    advance(20);
    assert.equal(spray.drops.count,0,'no emission without contact');
    assert.ok(tracks.points[0].w<0,'no connected line through a gap');
    assert.equal(tracks.points[1].z,prior.z,'mark stays on the road');
    assert.ok(Math.abs(tracks.points[1].w-20/30)<1e-6,'age is elapsed time');
    for(const w of wheels){w.contact=true;w.tag='grass';}
    advance(32);
    assert.equal(spray.drops.count,0,'no spray on grass');
    assert.ok(!tracks.active,'prints fade without fresh road contact');
    for(const w of wheels)w.tag='asphalt';
    advance();
    assert.ok(spray.drops.count>0);
    root.position.x+=1500;
    advance(1);
    assert.equal(spray.drops.count,0,'a reset clears the wake');
    assert.ok(!tracks.active,'no prints between districts');
    advance();
    assert.ok(tracks.active);
    film.value=0;
    advance(1);
    assert.equal(spray.drops.count,0,'switching to dry clears the wake');
    assert.ok(!tracks.active);
    spray.dispose();
    assert.equal(scene.children.length,0);
  }
  console.log('PASS tire spray follows tire contact, surface, water level, reset and vehicle budget');
  console.log('PASS wet tire tracks follow the rear wheels, hold street position, break and fade');
}

{
  const grid = new ColliderGrid();
  const dome = graniteDome({offset:{x:10530,z:-2200},colliders:grid,groundAt:(x,z)=>43+.01*(x-861)-.02*(z+422)});
  assert.ok(Math.abs(dome.position.y-43)<1.5,'the mountain stands on the ground at its foot');
  const {position:p,normal:n,uv}=dome.geometry.attributes;
  assert.equal(grid.count,360);
  assert.ok([p,n,uv].every(a=>a.array.every(Number.isFinite)));
  const pole = new THREE.Vector3(), seam = new THREE.Vector3();
  for (let i=0;i<p.count;i++) if(uv.getX(i)===0) {
    let j=i+1;
    while(j<p.count && uv.getX(j)>0)j++;
    for (const a of [p,n])assert.ok(pole.fromBufferAttribute(a,i).distanceTo(seam.fromBufferAttribute(a,j-1))<.001);
  }
  console.log('PASS granite dome has finite attributes and a continuous perimeter seam');
}
