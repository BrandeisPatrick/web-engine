// A small local reflection probe for the driver's paint and windows. Both
// sources already exist in the city: its coloured, oriented skyline hulls
// and the atlas of the trees seen at a distance. Read the original instance
// transforms, never the visibility list for the main camera. In particular,
// a tree behind the driver stays visible in a reflection as the car passes it.
import {
  BoxGeometry, Color, PerspectiveCamera, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute,
  InstancedBufferGeometry, InstancedMesh, LinearFilter, Mesh, NoBlending,
  PlaneGeometry, Scene, ShaderMaterial, Vector3, WebGLRenderTarget,
} from 'three';

const BLOCKS = 512, TREES = 768, STEP = 16;
// Stereographic projection. One hemisphere covers the skyline, front,
// sides and rear at once. A short margin below the horizon leaves room
// for the broader reflection on paint. Project with a radial depth test.
const HEMISPHERE = /* glsl */`
vec4 atlasPoint(vec3 p) {
  vec3 v=p-cameraPosition;
  float d=max(.001,length(v));
  float w=max(.001,d+v.y);
  return vec4(v.xz*.886,(min(1.,d/100.)-1.)*w,w);
}
`;
const WALL_VERT = HEMISPHERE + /* glsl */`
varying vec3 vP, vN, vTone;
void main() {
  vP = (instanceMatrix*vec4(position,1.)).xyz;
  vN = normalize(mat3(instanceMatrix)*normal);
  vTone = instanceColor;
  gl_Position = atlasPoint(vP);
}
`;
const WALL_FRAG = /* glsl */`
uniform vec3 uSun;
uniform float uNight;
varying vec3 vP,vN,vTone;
void main() {
  vec2 bay = vec2(dot(vP.xz,vec2(-vN.z,vN.x))/3.15,(vP.y+.38)/3.52);
  vec2 width = max(vec2(.04),fwidth(bay)*.68);
  vec2 edge = smoothstep(vec2(.325,.28)-width,vec2(.325,.28)+width,abs(fract(bay)-.5));
  float aa = smoothstep(.15,.76,max(width.x,width.y));
  float glass = mix((1.-edge.x)*(1.-edge.y),.38,aa)*(1.-abs(vN.y));
  float pane = fract(dot(floor(bay), vec2(.75487767,.56984029)));
  float lit = mix(smoothstep(.53,.79,pane),.34,aa);
  float sun = max(0.,dot(vN,uSun));
  float base = .58+.42*smoothstep(1.,21.,vP.y);
  vec3 wall = (.042+vTone)*(.42+1.07*sun)*base;
  vec3 window = vec3(.046,.075,.13) * (.8+.36*pane);
  vec3 value = mix(wall,window,glass);
  float tint=fract(dot(floor(bay),vec2(.19,.657)));
  vec3 light=mix(vec3(.69,.47,.26),vec3(.43,.52,.64),smoothstep(.62,.94,tint));
  value = mix(value,vec3(.009,.012,.021)+glass*lit*light,uNight);
  float fade = 1.-smoothstep(103.,147.,length(cameraPosition-vP));
  gl_FragColor = vec4(value*fade,fade);
}
`;

const TREE_VERT = HEMISPHERE + /* glsl */`
uniform vec4 uSpecies[8];
uniform vec4 uAtlas;
attribute vec4 iPos, iScl;
varying vec2 vUV;
varying float vFade;
void main() {
  float sp=floor(iScl.z+.5);
  vec4 b=uSpecies[int(sp)];
  float c=cos(iPos.w), s=sin(iPos.w);
  vec3 p=iPos.xyz+vec3(b.x*c+b.z*s,b.y,-b.x*s+b.z*c)*iScl.xyx;
  vec3 v=cameraPosition-p;
  vec3 r=normalize(vec3(v.z,0.,-v.x)+vec3(.0001,0.,0.));
  vec3 up=normalize(cross(normalize(v),r));
  vec3 corner=p + b.w*(r*position.x*iScl.x+up*position.y*iScl.y);
  gl_Position=atlasPoint(corner);
  // A fixed side of each tree avoids frame-to-frame changes of silhouette.
  float tile=sp*20.+floor(fract(iPos.w*.15915494)*8.);
  vec2 cell=vec2(mod(tile,uAtlas.x),floor(tile/uAtlas.x));
  vUV=(cell+uAtlas.w+uv*(1.-2.*uAtlas.w))*uAtlas.yz;
  vFade=1.-smoothstep(58.,86.,length(v));
}
`;
const TREE_FRAG = /* glsl */`
uniform sampler2D uLeaves;
uniform float uNight;
varying vec2 vUV;
varying float vFade;
void main() {
  vec4 t=texture2D(uLeaves,vUV);
  if (t.a<.29) discard;
  vec3 foliage=(vec3(.016,.022,.012)+t.rgb*vec3(.93,.80,.64))*(1.-.93*uNight);
  float k = smoothstep(.29,.58,t.a)*vFade;
  gl_FragColor=vec4(foliage*k,k);
}
`;

function skyline(world, scene, uniforms) {
  const hulls = world.farBuildings?.meshes || [];
  const geometry = new BoxGeometry(1,1,1,4,3,4).translate(0,.5,0);
  // Only the four facades are visible from the street. Subdivide long
  // runs so a projected cornice curves round the car without kinks.
  const sides=[];
  for (const i of geometry.index.array) if (geometry.attributes.normal.getY(i)===0) sides.push(i);
  geometry.setIndex(sides);
  const material = new ShaderMaterial({ uniforms, vertexShader: WALL_VERT, fragmentShader: WALL_FRAG, blending: NoBlending });
  const mesh = new InstancedMesh(geometry, material, BLOCKS);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.setColorAt(0, new Color());
  mesh.instanceColor.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  scene.add(mesh);
  function select(p) {
    let n=0;
    const matrix = mesh.instanceMatrix, color = mesh.instanceColor;
    for (const im of hulls) {
      const bound = im.boundingSphere;
      if (bound && bound.center.distanceToSquared(p) > (bound.radius+180)**2) continue;
      // Active blocks' transforms are held in full while they are replaced
      // by the detailed buildings in the primary view.
      const a = im.userData.full || im.instanceMatrix.array, rgb = im.instanceColor.array;
      for (let j=0, c=0; j<a.length && n<BLOCKS; j+=16,c+=3) {
        if ((a[j+12]-p.x)**2+(a[j+14]-p.z)**2 > 184*184) continue;
        matrix.array.set(a.subarray(j,j+16),n*16);
        color.setXYZ(n,rgb[c],rgb[c+1],rgb[c+2]);
        n++;
      }
    }
    mesh.count=n;
    matrix.needsUpdate=color.needsUpdate=true;
  }
  return { mesh, select };
}

function canopy(world, scene, uniforms) {
  const cells=[];
  world.group.traverse(o => { if (o.name==='veg-impostors' && o.material?.userData.impostor) cells.push(o); });
  if (!cells.length) return null; // the engine can also plant near meshes only
  const tree = cells[0].material;
  const geo = new InstancedBufferGeometry();
  const quad = new PlaneGeometry(2,2,3,3);
  geo.setIndex(quad.index);
  geo.setAttribute('position',quad.attributes.position);
  geo.setAttribute('uv',quad.attributes.uv);
  const attr = () => new InstancedBufferAttribute(new Float32Array(4*TREES),4).setUsage(DynamicDrawUsage);
  const iPos=attr(), iScl=attr();
  geo.setAttribute('iPos',iPos);
  geo.setAttribute('iScl',iScl);
  const mat = new ShaderMaterial({ uniforms: { ...uniforms, ...tree.userData.impostor, uLeaves:{value:tree.map} },
    vertexShader:TREE_VERT,fragmentShader:TREE_FRAG,side:DoubleSide,blending:NoBlending });
  const mesh=new Mesh(geo,mat);
  mesh.frustumCulled=false;
  scene.add(mesh);
  function select(p) {
    let n=0;
    for (const cell of cells) {
      const g=cell.geometry, bound=g.boundingSphere;
      if (cell.frustumCulled && bound && bound.center.distanceToSquared(p)>(bound.radius+110)**2) continue;
      const v=g.attributes.iPos.array, s=g.attributes.iScl.array;
      for (let j=0;j<v.length && n<TREES;j+=4) {
        if ((v[j]-p.x)**2+(v[j+2]-p.z)**2>105*105) continue;
        iPos.setXYZW(n,v[j],v[j+1],v[j+2],v[j+3]);
        iScl.setXYZW(n,s[j],s[j+1],s[j+2],s[j+3]);
        n++;
      }
    }
    geo.instanceCount=n;
    iPos.needsUpdate=iScl.needsUpdate=true;
  }
  return { mesh, select };
}

export function panorama({ world, renderer, desk }) {
  const scene = new Scene();
  const width=desk?512:192;
  const target = new WebGLRenderTarget(width, width, { generateMipmaps:false, minFilter:LinearFilter });
  target.texture.name = 'Atlanta · local reflections';
  const probe = new PerspectiveCamera();
  const uniforms = { uNight:{value:0}, uSun:{value:world.atmo.sunDir} };
  const items = [skyline(world,scene,uniforms), canopy(world,scene,uniforms)].filter(Boolean);
  const eye = new Vector3(1e6,0,0), anchor = eye.clone(), saved = new Color();
  let version = -1;
  const stats = { calls:0, triangles:0 };
  return {
    items, stats,
    texture: target.texture,
    update(p) {
      stats.calls=stats.triangles=0;
      if (eye.distanceToSquared(p) < .0025 && version===world.atmo.version) return;
      if (anchor.distanceToSquared(p)>STEP*STEP) {
        anchor.copy(p);
        for (const item of items) item.select(p);
      }
      const auto = renderer.autoClear, alpha = renderer.getClearAlpha();
      const rt=renderer.getRenderTarget();
      const face=renderer.getActiveCubeFace(), level=renderer.getActiveMipmapLevel();
      const info=renderer.info.render, calls=info.calls, tris=info.triangles;
      renderer.getClearColor(saved);
      try {
        renderer.autoClear=true;
        renderer.setClearColor(0,0);
        uniforms.uNight.value=world.atmo.darkness;
        probe.position.copy(p);
        renderer.setRenderTarget(target);
        renderer.render(scene,probe);
        stats.calls=info.calls-calls;
        stats.triangles=info.triangles-tris;
        // Precompilation visits the scene without issuing any draws. Don't
        // cache the cleared texture when the street is occupied. With the
        // clock stopped a parked car could otherwise keep it indefinitely.
        if (stats.calls > 0 || !items.some(({ mesh }) =>
          (mesh.isInstancedMesh ? mesh.count : mesh.geometry.instanceCount) > 0)) {
          eye.copy(p);
          version=world.atmo.version;
        }
      } finally {
        renderer.setRenderTarget(rt,face,level);
        renderer.setClearColor(saved,alpha);
        renderer.autoClear=auto;
      }
    },
    dispose() {
      target.dispose();
      for (const { mesh } of items) {
        mesh.dispose?.();
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}
