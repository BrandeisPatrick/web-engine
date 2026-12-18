// Georgia verges. Build one tuft of arching leaves, one flowering sprig
// and one broken granite slab. The live instances use the meadow's cache
// and follow the player. No per-location meshes or downloaded textures.
import * as T from 'three';
import { RBIT } from '@vibe/engine/world';

const forbidden=RBIT.WATER|RBIT.BUILDING|RBIT.ROAD|RBIT.SERVICE|RBIT.SIDEWALK;
const tau=2*Math.PI;
const up=new T.Vector3(0,1,0);
function clump(flowers) {
  const p=[],c=[],n=[],ix=[];
  const point=(x,y,z,shade,nx,nz)=>{
    p.push(x,y,z);
    n.push(nx,.80,nz);
    c.push(...shade);
    return p.length/3-1;
  };
  const seed=k=>Math.abs(Math.sin(19.23*k+.713)*137.293)%1;
  // Dark roots, a bright fold and narrow, drooping tips. Independent
  // vertex normals keep a blade softly lit when viewed edge-on.
  for(let i=0;i<(flowers?11:24);i++){
    const a=2.4*i, u=Math.cos(a), v=Math.sin(a);
    const h=.46+.45*seed(i+2), d=.18+.39*seed(i+11);
    const x=(.08+.21*seed(i+12))*u,z=(.08+.21*seed(i+12))*v;
    const k=.77+seed(i+22)*.56,r=.016+.024*seed(i+30);
    const leaf=(side,f,y,width,rgb)=>point(x+d*u*f-side*width*v,y*h,z+d*v*f+side*width*u,
      rgb.map(x=>x*k),u*.6-side*.15*v,v*.6+side*.15*u);
    const foot=[.013,.023,.009],mid=[.099,.163,.039];
    const root=leaf(-1,0,-.1,r,foot);
    leaf(1,0,-.1,r,foot);
    leaf(-1,.42,.69,r*.94,mid);
    leaf(1,.42,.69,r*.94,mid);
    leaf(0,1,1.03-d*.64,0,seed(i)<.19?[.39,.28,.092]:[.28,.32,.082]);
    ix.push(root,root+1,root+2,root+2,root+1,root+3,root+2,root+3,root+4);
  }
  if(flowers){
    for(let i=0;i<5;i++){
      const u=Math.cos(2.4*i),v=Math.sin(2.4*i),x=.31*u,z=.32*v,h=.76+.34*seed(10+i);
      const stem=[.074,.12,.027];
      const j=point(x*.3-.014,0,z*.3,stem,u*.41,v*.41);
      point(x*.3+.014,0,z*.3,stem,u*.41,v*.41);point(x,h,z,[.31,.34,.04],u*.41,v*.41);
      ix.push(j,j+1,j+2);
      for(let k=0;k<3;k++){
        const a=k*tau/3+.62*i, x0=x+.07*Math.sin(a),z0=z+.07*Math.cos(a);
        const j=point(x,h-.063,z,[.215,.083,.023],u*.6,v*.6);
        point(x0-.028*Math.cos(a),h,z0+.028*Math.sin(a),[.94,.48,.28],u*.6,v*.6);
        point(x0+.028*Math.cos(a),h+.023,z0-.028*Math.sin(a),[1,.7,.42],u*.6,v*.6);
        ix.push(j,j+1,j+2);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(n,3));
  g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setIndex(ix);
  return g;
}

function slab(){
  const g=new T.DodecahedronGeometry(1,1);
  const pos=g.attributes.position;
  const colors=[];
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    const bend=.07*Math.sin(x*5.+y*4.+z*7.)+.06*Math.sin(x*15.-z*13.);
    const h=Math.min(y*.84,.51+x*.12+z*.065)+bend;
    pos.setXYZ(i,x*(.96-bend),h,z*.77);
    const tone=.23+.61*T.MathUtils.smoothstep(h,-.01,.61)+.4*bend;
    colors.push(.26*tone,.235*tone,.189*tone);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  return g;
}

function layer(name,geo,material,cap) {
  const m=new T.InstancedMesh(geo,material,cap);
  m.name=name;
  m.frustumCulled=false;
  m.receiveShadow=true;
  m.instanceMatrix.setUsage(T.DynamicDrawUsage);
  m.setColorAt(0,new T.Color());
  m.instanceColor.setUsage(T.DynamicDrawUsage);
  m.count=0;
  return m;
}

export function groundCover(ctx,places,desk,tile,randomPair){
  const base=new T.MeshStandardMaterial({vertexColors:true,roughness:.91,side:T.DoubleSide});
  const tufts=layer('atlanta-verge',clump(false),base,desk?1480:420);
  const flowers=layer('atlanta-flowers',clump(true),base,desk?410:160);
  const stone=new T.MeshStandardMaterial({vertexColors:true,roughness:.86,bumpMap:places?.rockTexture??null,bumpScale:.038});
  const rocks=layer('atlanta-rocks',slab(),stone,desk?180:80);
  const all=[tufts,flowers,rocks];
  const {world:w,groundAt,offset}=ctx;
  const p=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3(),matrix=new T.Matrix4(),col=new T.Color();
  const tints=[[1.03,.96,.78],[.84,1.04,.94],[.67,.92,.67],[.94,.87,1.08],[1.17,.76,.72]];
  let hit=false;
  const conflict=()=>{hit=true};
  function valid(x,z,r,park){
    if(!park&&!w.verge.grassAt(x,z))return false;
    if(w.raster.any(x,z,r+.07,forbidden))return false;
    hit=false;
    w.net.segHash.forEachNear(x,z,r+.17,conflict);
    if(!hit)w.deckHash.forEachNear(x,z,r+.54,conflict);
    const a=x+offset.x,b=z+offset.z;
    return !hit&&!places?.occupies(a,b,r)&&!places?.paved?.(a,b,r)&&!places?.shopApron?.(a,b,r);
  }
  function plot(i,j){
    const points=[],rand=randomPair(i-548,j+411);
    const distance=(i*tile-11391)**2+(j*tile+2622)**2;
    const hill=distance<718*718;
    const meadow=hill||rand()>.27;
    if(!meadow)return points;
    for(let k=0;k<(hill?5:3);k++){
      const x=(i+rand())*tile-offset.x,z=(j+rand())*tile-offset.z;
      const park=(w.raster.get(x,z)&RBIT.PARK)!==0;
      if(!valid(x,z,.27,park))continue;
      let separation=13,yaw=0,broad=false;
      w.net.segHash.forEachNear(x,z,13,(sg,t,lat,d)=>{
        if(d-sg.hw>=separation)return;
        separation=d-sg.hw;
        yaw=Math.atan2(sg.bz-sg.az,sg.bx-sg.ax);
        broad=sg.hw>5;
      });
      if(!hill&&separation>9)continue;
      if(!hill&&!broad&&rand()<.58)continue;
      const sight=places?.inSightline(x+offset.x,z+offset.z);
      const wild=hill&&!sight||broad&&separation<6;
      const a=yaw+rand()*.47-.22,c=Math.cos(a),b=Math.sin(a);
      const size=(wild?.57:.28)*(.80+.77*rand());
      const kind=rand(),n=(desk?6:3)+Math.floor(rand()*(wild?6:3));
      const tint=Math.floor(rand()*tints.length);
      for(let t=0;t<n;t++){
        const along=3.35*(t/n-.5),across=(rand()-.5)*1.46;
        const u=x+c*along-b*across,v=z+b*along+c*across;
        const rock=hill&&!sight&&kind<.34&&t<2&&separation>2.9;
        const r=rock?.53+rand()*.97:size*(.69+.63*rand());
        if(!valid(u,v,r*1.15,!!(w.raster.get(u,v)&RBIT.PARK)))continue;
        const y=groundAt(u,v)+(park?.024:0);
        const h=rock?r*(.54+.68*rand()):size*(.65+.72*rand());
        points.push(rock?2:kind>.48&&rand()<.43?1:0,u,y-(rock?h*.115:0),v,rand()*tau,h,r,tint);
      }
    }
    return points;
  }
  return {
    all,plot,
    begin(){for(const m of all)m.count=0},
    put(points,cam,radius){
      for(let i=0;i<points.length;i+=8){
        const index=points[i],m=all[index];
        if(m.count>=m.instanceMatrix.count)continue;
        const x=points[i+1],y=points[i+2],z=points[i+3];
        const d=(x-cam.x)**2+(z-cam.z)**2;
        if(d>=radius*radius)continue;
        const fade=T.MathUtils.smoothstep(radius-Math.sqrt(d),0,12);
        const h=points[i+5],r=points[i+6];
        const height=Math.max(.0001,fade*h);
        matrix.compose(p.set(x,y-h*(1.-fade)*.27,z),q.setFromAxisAngle(up,points[i+4]),s.set(r,height,r));
        m.setMatrixAt(m.count,matrix);
        const c=tints[points[i+7]];
        col.setRGB(c[0],c[1],c[2]);
        m.setColorAt(m.count++,col);
      }
    },
    end(){
      for(const m of all){
        m.visible=m.count>0;
        if(m.visible)for(const a of [m.instanceMatrix,m.instanceColor]){
          a.clearUpdateRanges();a.addUpdateRange(0,m.count*a.itemSize);a.needsUpdate=true;
        }
      }
    },
  };
}
