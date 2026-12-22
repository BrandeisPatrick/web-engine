// One granite outcrop inside the park loop. Positions in the same frame as the road bake.
// The cliff has a steep north face and a longer, wooded descent to the south.
import * as THREE from 'three';

const X = 11391, Z = -2622, RX = 347, RZ = 242;
export const insidePark = (x, z) => ((x - X) / 485) ** 2 + ((z - Z) / 413) ** 2 < 1;
const ridge = (a) => 1 + 0.048 * Math.sin(3 * a + 0.3) + 0.023 * Math.sin(6 * a) + 0.012 * Math.cos(9 * a);
const tau = Math.PI * 2;
const local = (a, r) => {
  const x = Math.cos(a) * RX * r, z = Math.sin(a) * RZ * r;
  return [X + x * 0.982 - z * 0.19, Z + x * 0.19 + z * 0.982];
};

// One repeatable mineral field, from metre-size inclusions up to broad
// slabs. The granite face uses the same small texture at three orientations.
function granite() {
  const n = 256, pixels = new Uint8Array(n*n*4), field = new Float32Array(n*n);
  let seed = 501;
  for (let i=0; i<field.length; i++) field[i]=(seed=seed*16807%2147483647)/2147483647;
  function noise(x, y, size) {
    const u=x*size/n, v=y*size/n;
    const i=Math.floor(u), j=Math.floor(v);
    const x1=(i+1)%size, y1=(j+1)%size;
    let a=u-i, b=v-j;
    a*=a*(3-2*a); b*=b*(3-2*b);
    return (field[i+j*n]*(1-a)+field[x1+j*n]*a)*(1-b)
      + (field[i+y1*n]*(1-a)+field[x1+y1*n]*a)*b;
  }
  for (let j=0;j<n;j++) for (let i=0;i<n;i++) {
    const k=(j*n+i)*4, f=field[k/4];
    const low=noise(i,j,8), mid=noise(i,j,24), grain=noise(i,j,80);
    pixels[k] = Math.round(255*(.45*low+.29*mid+.16*grain+.10*f));
    pixels[k+1] = Math.round(255*(.71*mid+.29*grain));
    pixels[k+2] = Math.round(255*(.46*grain+.54*f));
    pixels[k+3] = 255;
  }
  const m = new THREE.DataTexture(pixels,n,n);
  m.wrapS=m.wrapT=THREE.RepeatWrapping;
  m.generateMipmaps=true;
  m.minFilter=THREE.LinearMipmapLinearFilter;
  m.magFilter=THREE.LinearFilter;
  m.needsUpdate=true;
  return m;
}

// Across the cliff the water stains run almost vertically. Move the washes
// round the dome with its angular coordinate. Every repeat is a whole
// number round the perimeter and the summit fades to exposed pale rock.
const cliff = /* glsl */`{
  vec2 q = vMapUv;
  float flank = smoothstep(.75,3.6,q.y);
  vec3 grain = texture2D(map,q*vec2(6.,3.5)).rgb;
  vec3 slabs = texture2D(map,q*vec2(4./13.,.39)).rgb;
  vec2 fall = vec2(q.x+.015*(slabs.r-.5)+.004*(slabs.g-.5),q.y);
  vec3 seams = texture2D(map,fall*vec2(9./13.,.092)).rgb;
  vec3 streak = texture2D(map,fall*vec2(3.,.116)).rgb;
  float runoff = smoothstep(.412,.707,.59*seams.r+.19*seams.g+.22*streak.r);
  float dark = runoff*(.35+.65*smoothstep(.18,.62,streak.g));
  float scale = q.y*3.13+slabs.r*.44+.036*grain.r;
  float shelf = abs(fract(scale)-.5);
  float fracture = 1.-smoothstep(.014,.026+.56*fwidth(scale),shelf);
  // Broad exfoliation sheets meet diagonal veins. Chip the margins
  // with mineral inclusions. Use whole repeats around the dome.
  vec2 sheeting=vec2(q.x*2.+q.y*.61,q.y*.96-q.x);
  vec3 cuts=texture2D(map,sheeting).rgb;
  vec3 cleft=texture2D(map,vec2(4.*q.x-1.7*q.y,q.y*.65)+.036*cuts.rg).rgb;
  float gap=abs(cuts.r-.53+.1*(slabs.g-.5)+.04*(cleft.r-.5));
  float vein=(1.-smoothstep(.003,.014+.49*fwidth(gap),gap))*smoothstep(.31,.62,cleft.r);
  float mineral = .92 + .84*(slabs.r-.5) + .88*(grain.g-.5) + .84*(grain.b-.5);
  mineral *= 1. - flank*(.39*dark+.18*runoff+.41*fracture*slabs.g);
  mineral *= 1.-.51*vein+.34*(cuts.g-.5)+.36*(cleft.r-.5);
  mineral += .28*(seams.b-.5)*flank;
  float lichen=smoothstep(.59,.72,.48*slabs.g+.36*grain.r+.16*streak.r)
    * smoothstep(3.5,5.4,q.y);
  vec3 crust=mix(vec3(.82,.87,.96),vec3(1.21,1.04,.86),smoothstep(.22,.7,slabs.r));
  diffuseColor.rgb *= mix(crust*max(.07,mineral),vec3(.29,.33,.16),lichen*.8);
}`;

// Saplings and small stands on the ledges below the bare crown. Their
// roots are on the sloped rock, inside the park's collision ring. Reuse
// the baked oak and loblolly textures of the roadside trees in one batch.
function hillside(source, positions, scales, shades, origin) {
  const g = new THREE.InstancedBufferGeometry(), base = source.geometry;
  for (const attr of ['position','normal','uv']) g.setAttribute(attr,base.attributes[attr]);
  g.setIndex(base.index);
  for (const [name, vals] of [['iPos',positions],['iScl',scales],['aTint',shades]]) {
    g.setAttribute(name,new THREE.InstancedBufferAttribute(new Float32Array(vals),4));
  }
  g.instanceCount=positions.length/4;
  g.boundingSphere=new THREE.Sphere(new THREE.Vector3(origin.x,origin.y+48,origin.z),405);
  // No near-model handoff on the inaccessible face. Retain the original
  // view-dependent atlas, wind and lighting when passing the foothills.
  const m=source.material.clone(), fade={ value:new THREE.Vector4(0,1,0,0) };
  const compile=source.material.onBeforeCompile, key=source.material.customProgramCacheKey();
  m.onBeforeCompile=(s,renderer)=>{
    compile.call(m,s,renderer);
    s.uniforms.uFade=fade;
  };
  m.customProgramCacheKey=()=>key;
  const stand=new THREE.Mesh(g,m);
  stand.name='veg-stone-slope';
  stand.receiveShadow=true;
  return stand;
}

export function graniteDome({ offset, colliders, world, groundAt }, landscape) {
  // the mean of the ground round its foot (the rock itself goes on 5 m below that)
  let foot = 0;
  for (let i = 0; i < 48; i++) { const [x, z] = local(i / 48 * tau, 1); foot += groundAt(x - offset.x, z - offset.z) / 48; }
  const geo = new THREE.BufferGeometry(), xyz = [], uv = [], colors = [], ix = [];
  const source=landscape && world?.props?.trees?.group?.getObjectByName('veg-impostors');
  const positions=[], scales=[], shades=[], canopy=[];
  const N = 224, R = 56, rock = new THREE.Color(), warm = new THREE.Color(0xd0c3b5), grey = new THREE.Color(0x8c8987);
  const moss = new THREE.Color(0x4f5935);
  let seed = 115;
  for (let j = 0; j <= R; j++) for (let i = 0; i <= N; i++) {
    const a = i % N / N * tau, t = j / R, s = Math.sin(a);
    const r = Math.sin(t * Math.PI * 0.5) * ridge(a);
    const [x, z] = local(a, r), u = x - X, v = z - Z;
    const fissure = 0.5 + 0.5 * Math.sin(21 * a + t * 1.1 + 2.3 * Math.sin(4 * a));
    const vein = 0.5 + 0.5 * Math.cos(91 * a + 1.5 * Math.sin(3 * t + a * 14) + 0.6 * Math.cos(11 * a));
    const shelf = Math.sin(72*t + .73*Math.sin(11*a) + 1.7*Math.sin(5*a+6*t));
    const y = 122 * Math.pow(Math.max(0, Math.cos(t * Math.PI * 0.5)), 1.13 + s * 0.44)
      + (1 - t) * (u * 0.08 - v * 0.035) - 5
      + (3.8 * Math.sin(u * 0.033 + v * 0.014) + 2 * Math.sin(v * 0.094 - u * 0.049) + 2.4 * vein) * t
      + (.45 * Math.cos(u*.52-v*.23) + .83*Math.sin(u*.196+v*.27)) * t
      + Math.sin(t*Math.PI) * (Math.max(-s,0) * (6.27*Math.sin(6*a+t) + 3.33*fissure)
        + 1.13*shelf+.52*Math.sin(51*a+3*t));
    const streak = 0.47 * vein + 0.53 * fissure;
    const shade = (seed = seed * 16807 % 2147483647) / 2147483647;
    rock.copy(warm).lerp(grey, 0.11 + 0.85 * streak * t).multiplyScalar(0.81 + 0.31 * shade);
    const ledge = 47 + 24*s + 13*Math.sin(7*a+.45) + 29*streak - y;
    const woods=THREE.MathUtils.smoothstep(ledge,0,34);
    rock.lerp(moss, woods);
    canopy.push(woods);
    xyz.push(u, y, v); colors.push(rock.r, rock.g, rock.b);
    uv.push(i * 13 / N, t * 5.5);
    if (j && i) {
      const k = j * (N + 1) + i, p = k - N - 1;
      ix.push(p - 1, k, k - 1);
      if (j > 1) ix.push(p - 1, p, k);
    }
  }
  if (source) {
    // Anchor each tree to a point inside a triangle. Using the vertices
    // would plant the forest in straight rows on the southern slope.
    const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
    for (let i=0;i<ix.length;i+=3) {
      const a=ix[i], b=ix[i+1], c=ix[i+2];
      const cover=(canopy[a]+canopy[b]+canopy[c])/3;
      if (cover<.17 || rnd()>.94*cover) continue;
      const r=Math.sqrt(rnd()), u=1-r, v=r*rnd(), w=r-v;
      const coord=k=>xyz[3*a+k]*u+xyz[3*b+k]*v+xyz[3*c+k]*w;
      const x=coord(0), y=coord(1), z=coord(2);
      if (y<1.6 || (z < -95 && cover<.52)) continue;
      const s=(.38+.56*cover)*(.72+rnd()*.55);
      positions.push(x+X-offset.x,foot+y-1.4,z+Z-offset.z,tau*rnd());
      scales.push(s,s*(.67+rnd()*.51),rnd()<.48?5:rnd()<.66?1:0,0);
      shades.push(.22+rnd()*.07,.29+rnd()*.08,.17+rnd()*.05,.62);
    }
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(ix); geo.computeVertexNormals();
  // Both edges of the texture seam share one normal and the crown is a single smooth point.
  const n = geo.getAttribute('normal');
  for (let i = 0; i <= N; i++) n.setXYZ(i, 0, 1, 0);
  for (let j = 1; j <= R; j++) {
    const a = j * (N + 1), b = a + N;
    const m = new THREE.Vector3().fromBufferAttribute(n, a).add(new THREE.Vector3().fromBufferAttribute(n, b)).normalize();
    n.setXYZ(a, m.x, m.y, m.z); n.setXYZ(b, m.x, m.y, m.z);
  }
  const map = granite();
  const material = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.84, map, bumpMap:map, bumpScale:.95 });
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', cliff);
  };
  material.customProgramCacheKey = () => 'granite-runoff';
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'Stone Mountain • granite dome';
  mesh.position.set(X - offset.x, foot, Z - offset.z);
  if (source && positions.length) landscape.add(hillside(source,positions,scales,shades,mesh.position));
  mesh.receiveShadow = mesh.castShadow = true;
  // Keep vehicles out of the cliff. The ring lies well inside the park road.
  for (let i = 0; i < 360; i++) {
    const a = tau * i / 360, [x, z] = local(a, ridge(a));
    const [u, v] = local(a + tau / 360, ridge(a + tau / 360));
    colliders.add(Math.min(x, u) - offset.x - 0.4, foot - 8, Math.max(x, u) - offset.x + 0.4, foot + 18,
      Math.min(z, v) - offset.z - 0.4, Math.max(z, v) - offset.z + 0.4, 1);
  }
  return mesh;
}

export function parkTrees(map) {
  let seed = 7167;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 3400; i++) {
    const a = rnd() * tau;
    const [x, z] = local(a, ridge(a) + 0.01 + 0.68 * rnd());
    if (Math.abs(x - 11215) < 75 && z < -2935) continue;
    map.trees.push([x, z, 'wood']);
  }
}
