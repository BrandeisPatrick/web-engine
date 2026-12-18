// Finishing parts on the player's car. Positions are metres in the same
// frame as the Blender bodies. Append to the private opaque body at creation
// so shadows, motion vectors, mirrors and disposal follow the original mesh.
import { BufferAttribute, Vector3 } from 'three';

// Linear colour, roughness, metalness, clearcoat, body paint, light code.
const gasket = [.008,.009,.011, .62,.04,0,0,0];
const satin = [.032,.037,.041, .34,.51,.15,0,0];
const alloy = [.235,.255,.27, .26,.83,.35,0,0];
const carbon = [.014,.017,.022, .25,.32,.74,0,0];
const cherry = [.12,.002,.002, .27,.24,.85,0,2.42];
const red = [.33,.003,.002, .19,.16,.91,0,2.06];

function trimBuilder(g) {
  const position=[],normal=[],color=[],aSurf4=[],aUvT=[],indices=[];
  const tangent=new Vector3(), cross=new Vector3(), n=new Vector3();
  const vertex=(q,m,x=n.x,y=n.y,z=n.z)=>{
    position.push(...q);
    normal.push(Math.round(x*127),Math.round(y*127),Math.round(z*127));
    for (let i=0;i<3;i++)color.push(Math.round(m[i]*65535));
    for (let i=3;i<7;i++)aSurf4.push(Math.round(m[i]*255));
    aUvT.push(0,0,0,m[7]);
  };
  // Flat and chamfered sections have an independent normal on each face.
  function face(m,a,b,c,d) {
    tangent.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    cross.set(c[0]-a[0],c[1]-a[1],c[2]-a[2]);
    n.crossVectors(tangent,cross);
    if (n.lengthSq()<1e-20)return;
    n.normalize();
    const k=position.length/3;
    vertex(a,m);vertex(b,m);vertex(c,m);
    indices.push(k,k+1,k+2);
    if (d){vertex(d,m);indices.push(k,k+2,k+3)}
  }
  // A convex section in (height, depth), counterclockwise from the right.
  function sweep(m,rings) {
    const last=rings.length-1, count=rings[0].length;
    for(let i=1;i<rings.length;i++){
      const a=rings[i-1], b=rings[i];
      for(let j=0;j<count;j++){
        const next=(j+1)%count;
        face(m,a[j],a[next],b[next],b[j]);
      }
    }
    const a=rings[0], b=rings[last];
    for(let j=1;j<count-1;j++){
      face(m,a[0],a[j+1],a[j]);face(m,b[0],b[j],b[j+1]);
    }
  }
  function beam(m,x,y,z,w,h,d,round=.003,drop=0,recess=0){
    const b=Math.min(round,h*.42,d*.42);
    const ys=h*.5,zs=d*.5;
    const section=[[-ys,-zs+b],[-ys+b,-zs],[ys-b,-zs],[ys,-zs+b],
      [ys,zs-b],[ys-b,zs],[-ys+b,zs],[-ys,zs-b]];
    // Only subdivide where the curved beam would visibly leave its seat.
    const bend=Math.max(Math.abs(drop),Math.abs(recess));
    const cuts=bend>.04?10:bend>.01?6:bend>0?4:1;
    const rings=[];
    for(let j=0;j<=cuts;j++){
      const t=(2*j/cuts)-1;
      rings.push(section.map(([dy,dz])=>[x+t*w*.5,y+dy-drop*t*t,z+dz-recess*t*t]));
    }
    sweep(m,rings);
  }
  // Spun lips with actual inside walls. The existing exhausts run inside
  // these sleeves. A dark lining hides the bright back face of the old pipe.
  function ferrule(x,y,z,rx,ry) {
    const steps=36;
    const ring=(r,d,t)=>[x+rx*r*Math.cos(t),y+ry*r*Math.sin(t),z+d];
    const profile=[[.97,-.115],[1,-.009],[.992,-.003],[.96,0],[.881,0],[.848,-.004],[.82,-.014],[.77,-.048]];
    for(let j=1;j<profile.length;j++){
      const [r,d]=profile[j-1],[s,e]=profile[j];
      const m=j===1?satin:j<=5?alloy:gasket;
      const k=position.length/3;
      for(let i=0;i<=steps;i++){
        const t=i*Math.PI*2/steps;
        n.set((e-d)*Math.cos(t)/rx,(e-d)*Math.sin(t)/ry,r-s).normalize();
        vertex(ring(r,d,t),m);vertex(ring(s,e,t),m);
        const id=k+i*2;
        if(i)indices.push(id-2,id,id+1,id-2,id+1,id-1);
      }
    }
    for(let i=0;i<steps;i++){
      face(gasket,[x,y,z-.062],ring(.77,-.048,Math.PI*2*i/steps),ring(.77,-.048,Math.PI*2*(i+1)/steps));
    }
  }
  function finish(){
    const start=g.attributes.position.count;
    const count=start+position.length/3;
    if(!indices.length)return;
    const Index=count>65535?Uint32Array:Uint16Array;
    const id=new Index(g.index.count+indices.length);
    id.set(g.index.array);
    for(let k=0;k<indices.length;k++)id[g.index.count+k]=start+indices[k];
    // Leave the per-instance brake, colour and transform attributes alone.
    for(const [name,extra] of Object.entries({position,normal,color,aSurf4,aUvT})){
      const orig=g.attributes[name];
      const data=new orig.array.constructor(count*orig.itemSize);
      data.set(orig.array);
      data.set(extra,orig.array.length);
      g.setAttribute(name,new BufferAttribute(data,orig.itemSize,orig.normalized));
    }
    g.setIndex(new BufferAttribute(id,1));
    g.userData.tris=id.length/3;
    g.computeBoundingBox();g.computeBoundingSphere();
  }
  return {face,beam,sweep,ferrule,finish};
}

function coupe({beam,sweep,ferrule}) {
  // Ducktail. Two short aluminium mounts with rubber feet and a full-width
  // carbon blade. The tips turn down to meet the curves of the rear wings.
  for(const sign of [-1,1]){
    const x=sign*.552;
    beam(gasket,x,1.092,2.252,.095,.026,.187,.009);
    sweep(satin,[-.026,.026].map(dx=>[[x+dx,1.085,2.176],[x+dx,1.168,2.237],
      [x+dx,1.173,2.307],[x+dx,1.081,2.335]]));
    beam(alloy,x,1.15,2.28,.064,.009,.108,.002);
  }
  const rings=[];
  for(let i=-14;i<=14;i++){
    const u=i/14, t=u*u, k=1.-.34*t*t;
    const x=u*.819, y=1.187-.033*t-.021*t*t, z=2.281-.048*t-.065*t*t;
    rings.push([[-.016,-.081],[.005,-.103],[.017,-.085],[.027,.061],
        [.025,.089],[.014,.098],[-.008,.094],[-.023,.025]].map(([h,d])=>[x,y+h*k,z+d*k]));
  }
  sweep(carbon,rings);
  // High centre stop lamp and its smoked surround, just below the blade.
  beam(gasket,0,1.099,2.378,.46,.039,.049,.01,.004,.004);
  beam(cherry,0,1.101,2.402,.414,.021,.009,.003,.004,.004);
  for(let i=-9;i<=9;i++)beam(red,i*.0207,1.101-.003*(i/9)**2,2.407-.003*(i/9)**2,.017,.008,.003,.001);
  // Deep rear valance with an inset mesh, parking reflectors and radiused outlets.
  beam(gasket,0,.37,2.31,1.55,.178,.132,.029,-.041,.057);
  beam(carbon,0,.45,2.353,1.53,.023,.080,.008,-.031,.065);
  beam(satin,0,.451,2.392,.73,.009,.008,.002,.001,.015);
  for(let i=-2;i<=2;i++)beam(satin,i*.145,.343,2.355,.012,.144,.103,.004);
  for(let i=0;i<4;i++)beam(satin,0,.31+i*.032,2.381,.685,.011,.016,.003,.003,.017);
  for(const sign of [-1,1]){
    // Roll the corners into the diffuser instead of boxing in the pipes.
    sweep(gasket,[-1,-.94,-.81,-.48,.48,.81,.94,1].map(u=>{
      const t=u*u*u*u,x=sign*.49+u*.146;
      return [[x,.264+.052*t,2.294],[x,.445-.008*t,2.299],
        [x,.423-.018*t,2.363],[x,.392-.022*t,2.383],[x,.283+.043*t,2.381]];
    }));
    ferrule(sign*.47,.34,2.411,.094,.068);
    for(let j=0;j<3;j++)beam(satin,sign*(.733+.008*j),.346+.036*j,2.316,.155,.014,.073,.005);
  }
}

function pickup({beam}) {
  // Bed rails, tie-down loops and grippy, ribbed caps on the rear steps.
  for(const sign of [-1,1]){
    const x=sign*.884;
    beam(gasket,x,1.385,2.19,.073,.026,1.194,.008);
    beam(alloy,x,1.399,2.19,.030,.007,1.125,.002);
    for(const z of [1.85,2.49]){
      for(const end of [-1,1])beam(satin,x,1.414,z+end*.072,.041,.055,.031,.008);
      beam(carbon,x,1.438,z,.042,.032,.178,.009);
    }
    for(let i=0;i<9;i++)beam(gasket,sign*(.298+i*.047),.747,2.857,.026,.012,.079,.003);
  }
  // A folded leading edge protects the paint when loads slide over the gate.
  beam(gasket,0,1.382,2.779,1.667,.026,.093,.009);
  beam(satin,0,1.368,2.829,1.657,.018,.021,.006);
  for(let j=-9;j<=9;j++)beam(satin,j*.081,1.397,2.781,.049,.008,.063,.003);
}

function saloon({beam}){
  beam(carbon,0,1.067,2.285,1.401,.032,.101,.01,.017,.108);
  beam(alloy,0,1.081,2.319,1.373,.007,.016,.002,.016,.102);
  beam(carbon,0,.395,2.311,1.37,.078,.093,.018,.024,.071);
  for(const s of [-1,1])beam(alloy,s*.455,.401,2.327,.33,.013,.039,.005);
}

function crossover({beam}){
  beam(satin,0,.364,2.247,1.28,.056,.077,.019,-.01,.049);
  beam(alloy,0,.353,2.287,1.135,.016,.014,.006,-.006,.032);
  for (const sign of [-1,1]) {
    beam(satin,sign*.666,.412,2.253,.184,.047,.087,.016);
    beam(alloy,sign*.666,.42,2.297,.153,.008,.008,.003);
  }
}

const builders={'v8-coupe':coupe,'pickup-crew':pickup,saloon,crossover};
export function finishCar(player){
  const body=player.visual?.body, build=builders[player.def.id];
  if(!body||!build||body.geometry.userData.atlTrim)return;
  const builder=trimBuilder(body.geometry);
  build(builder);
  builder.finish();
  body.computeBoundingSphere();
  body.geometry.userData.atlTrim=true;
}
