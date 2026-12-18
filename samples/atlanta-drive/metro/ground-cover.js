// Georgia verges. Build one tuft of arching leaves, one flowering sprig
// and one broken granite slab. The live instances use the meadow's cache
// and follow the player. No per-location meshes or downloaded textures.
import * as T from 'three';
import { RBIT } from '@vibe/engine/world';
import { buildLedges } from './park-road.js';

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
  // Angular plan with bevels along the upper edge. The two bands tucked
  // into the face break up the rim of a slab seen at driver height.
  const g=new T.BufferGeometry(), p=[], colors=[], ix=[], N=18;
  const profile=[[-.45,.87],[.09,.99],[.37,.93],[.47,.86],[.51,.89],[.79,.80],[.91,.66],[.98,.42]];
  for (let j=0;j<profile.length;j++) {
    const [h,r]=profile[j];
    for(let i=0;i<N;i++) {
      const a=tau*i/N;
      const radius=r*(.94+.067*Math.cos(3*a-.8)+.044*Math.sin(7*a)+.031*Math.cos(13*a+2.4*h));
      const x=Math.cos(a)*radius, z=Math.sin(a)*radius;
      const y=h+.13*x-.23*z+.08*Math.sin(5*a-2.9*h)*r;
      p.push(x+.095*h,y,z);
      const tone=(.19+.83*T.MathUtils.smoothstep(y,-.14,.79))*(j===3?.48:1);
      colors.push(.31*tone,.278*tone,.247*tone);
      const k=i+j*N, next=j*N+(i+1)%N;
      if(j) ix.push(k-N,k,next,next,next-N,k-N);
      if(j===profile.length-1) ix.push(k,profile.length*N,next);
    }
  }
  p.push(.125,.99,0); colors.push(.332,.31,.278);
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

// Use the dome's mineral field at arm's length. The texture axes follow
// each exposed face. A second, tilted layer lays sediment in the cracks.
function stoneFinish(map){
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.89});
  if (!map) return m;
  m.onBeforeCompile=shader=>{
    shader.uniforms.uMinerals={value:map};
    const source='varying vec3 vRockPos, vRockFace;\n';
    shader.vertexShader=source+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vRockPos=(instanceMatrix*vec4(position,1.)).xyz;
      vRockFace=abs(mat3(instanceMatrix)*normal);
    `);
    shader.fragmentShader=source+'uniform sampler2D uMinerals;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 rock=vRockPos;
      vec3 blend=pow(vRockFace,vec3(4.));
      blend/=max(.0001,dot(blend,vec3(1.)));
      vec3 ledge=texture2D(uMinerals,rock.zy*.21).rgb*blend.x
        +texture2D(uMinerals,rock.xz*.21).rgb*blend.y
        +texture2D(uMinerals,rock.xy*.21).rgb*blend.z;
      vec2 slope=vec2(dot(rock.xz,vec2(.59,.73)),rock.y+.085*rock.x-.142*rock.z);
      vec3 flake=texture2D(uMinerals,slope*vec2(.44,1.2)).rgb;
      vec3 seam=texture2D(uMinerals,slope*vec2(.032,.27)+ledge.rg*.032).rgb;
      float line=abs(seam.r-.48+.035*(ledge.r-.5));
      float split=1.-smoothstep(.006,.025+fwidth(line)*.5,line);
      float grit=1.+1.13*(ledge.r-.5)+1.04*(ledge.g-.5)+1.16*(flake.b-.5);
      float lichen=smoothstep(.51,.76,.54*ledge.r+.3*seam.g+.16*flake.r);
      vec3 silica=mix(vec3(.79,.88,1.),vec3(1.19,1.02,.79),smoothstep(.24,.70,seam.r));
      diffuseColor.rgb*=max(.18,grit)*(1.-.74*split)*mix(silica,vec3(.32,.48,.143),lichen);
    `);
  };
  m.customProgramCacheKey=()=> 'atl-granite-verge';
  return m;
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
  const stone=stoneFinish(places?.rockTexture);
  const rocks=layer('atlanta-rocks',slab(),stone,desk?224:142);
  rocks.castShadow=desk;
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
  const ledges=places?.ledges ? buildLedges(places.ledges,ctx,valid) : null;
  if (ledges) places.ledges=null;
  function drawLedges(cam){
    if (!ledges || (cam.x+offset.x-11391)**2+(cam.z+offset.z+2622)**2>950**2) return;
    const range=desk?155:104;
    for(let i=0;i<ledges.length;i+=7){
      const x=ledges[i],z=ledges[i+2],d=(x-cam.x)**2+(z-cam.z)**2;
      if (d>=range*range) continue;
      const r=ledges[i+4],h=ledges[i+5],v=ledges[i+6];
      const f=T.MathUtils.smoothstep(range-Math.sqrt(d),0,36);
      matrix.compose(p.set(x,ledges[i+1]-(1-f)*h,z),q.setFromAxisAngle(up,ledges[i+3]),s.set(r,h,r*(.69+.2*v)));
      rocks.setMatrixAt(rocks.count,matrix);
      rocks.setColorAt(rocks.count++,col.setRGB(.72+.32*v,.78+.21*v,.85+.12*v));
    }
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
    begin(camera){for(const m of all)m.count=0;drawLedges(camera)},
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
        matrix.compose(p.set(x,y-h*(1.-fade)*.27,z),q.setFromAxisAngle(up,points[i+4]),s.set(r,index===2?height*.56:height,r));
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
