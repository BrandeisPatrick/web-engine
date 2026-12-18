// The glass and paint share the same reflected street. Sky pixels are
// transparent in the probe: the engine provides the real sky, clouds,
// direct sun and street lamps. The probe masks only blocked sky radiance.
import { Vector3, Vector4 } from 'three';
import { plateTexture } from './tags.js';
import { panorama } from './panorama.js';

const SKYLINE = /* glsl */`
uniform sampler2D uAtlView;
uniform sampler2D uAtlBlock;
uniform vec2 uAtlCentre;
uniform sampler2D uAtlTag;
uniform vec4 uAtlTrim;
uniform vec3 uAtlEye;
uniform float uAtlNight;
uniform vec4 uAtlHead[4];
uniform vec3 uAtlBack;
uniform vec3 uAtlAcross;
uniform float uAtlBlur;

vec4 reflectedStreet(vec3 r, float blur) {
  vec2 uv=.5+.443*r.xz/max(.08,1.+r.y);
  // A four-tap lobe directly on the small panorama. Avoid rebuilding its
  // whole mip pyramid every time a car moves.
  vec2 o=vec2(.49,.21)*blur/vec2(textureSize(uAtlView,0));
  vec2 k=vec2(-o.y,o.x);
  vec4 c=textureLod(uAtlView,uv+o,0.)+textureLod(uAtlView,uv-o,0.)
        +textureLod(uAtlView,uv+k,0.)+textureLod(uAtlView,uv-k,0.);
  return .25*c*smoothstep(-.12,-.035,r.y);
}

vec4 atlFinish(vec3 p, vec3 r, float ndv, float glass, float shelter) {
  vec3 ray = normalize(r+(p-uAtlEye)*.043);
  // Wide lobe on the paint, narrow on glass. Resolve the silhouette into
  // a broader band at glancing angles or at a crease in a stamped panel.
  float rate = length(fwidth(ray));
  float blur = uAtlBlur - .48*glass + min(1.2,8.*rate);
  vec4 city = reflectedStreet(ray,max(.0,blur));
  float horizon = 1.-smoothstep(.02,.22,r.y);
  float road = 1.-smoothstep(-.31,.027,r.y);
  float bottom = smoothstep(-.63,.02,r.y);
  float shop = smoothstep(-.33,-.10,r.y)*(1.-smoothstep(-.14,.06,r.y));
  vec4 behind = reflectedStreet(normalize(vec3(ray.x,.057,ray.z)),3.7);
  vec3 bounce = (.019 + .127*bottom)*vec3(.88,.936,1.)*(1.-.46*shelter);
  bounce *= 1.-.74*uAtlNight;
  bounce += (.31*shop + .038*bottom)*behind.rgb;
  vec3 value=mix(city.rgb,bounce,road);
  float blocked=mix(max(city.a,.58*horizon),.82,road);

  float shine=0., spill=0.;
  for (int i=0;i<4;i++) {
    vec3 toLamp=uAtlHead[i].xyz-p;
    float ld=dot(toLamp,toLamp);
    float ang=max(0.,1.-dot(r,toLamp*inversesqrt(max(.01,ld))));
    float flare=1./(1.+820.*ang);
    shine+=uAtlHead[i].w*(flare*flare+.033/(1.+15.*ang)) / (1.+.006*ld);
    spill+=uAtlHead[i].w/(1.+.007*ld);
  }
  value += (vec3(3.45,2.51,1.65)*shine+vec3(.069,.052,.039)*spill*bottom)*uAtlNight;
  float coat=.10+.32*pow(1.-ndv,4.);
  return vec4(value*coat*mix(1.,1.12,glass),blocked);
}
`;

function paintMaterial(m,U,glass) {
  if (!m || m.userData.atlClear) return;
  m.userData.atlClear=true;
  const prev=m.onBeforeCompile,cache=m.customProgramCacheKey.bind(m);
  m.onBeforeCompile=function(s,renderer) {
    prev.call(this,s,renderer);
    Object.assign(s.uniforms,U);
    const hook='#include <aomap_fragment>';
    if(!s.fragmentShader.includes(hook))throw Error('Missing Atlanta clear coat stage');
    // Keep the geometry's flutes and the dimmer perimeter round each
    // cell. The red LEDs burn brighter when the brake switch closes.
    s.vertexShader=s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
if (abs(aLamp-2.) < .5) {
  bool stopLamp = position.y>1.30 && abs(position.x)<.34;
  float diode=pow(max(0.,1.-2.*abs(aLamp-2.)),1.25);
  float run = stopLamp ? 0. : (.59 + uDark*.32);
  vLampE = vec3(1.,.009,.005)*diode*(run+aBrake*(1.52+.32*uDark));
}`);
    const tag='diffuseColor.rgb *= vehT.rgb * 4.0;';
    if (!s.fragmentShader.includes(tag)) throw Error('Missing Atlanta vehicle atlas');
    s.fragmentShader=s.fragmentShader.replace('#include <common>', '#include <common>\n'+SKYLINE)
      .replace(tag,`if(vehId==8.){
  vec2 size=vec2(1.,.5);
  vec3 tag = textureGrad(uAtlTag, vTexP.xy*size+vec2(0.,.5), vehGx*size, vehGy*size).rgb;
  diffuseColor.rgb = tag*.65;
  vehT.a=.38+.19*tag.b;
} else { ${tag} }`)
      .replace(hook,hook+`
{
  vec3 toCamera=normalize(vViewPosition)*mat3(viewMatrix);
  vec3 panel=normal*mat3(viewMatrix);
  vec3 p=cameraPosition-vViewPosition*mat3(viewMatrix);
  float varnish=${glass?'clamp(vSurf.z,0.,1.)':'vPaint'};
  // Long, very slightly convex panels spread a narrow reflected band.
  // Bend the normal in body space, so the pattern turns with the vehicle.
  float tail = smoothstep(.84,1.78,vObjPos.z);
  float y=vObjPos.y;
  float bulge=(y-.74)*.265 + .033*sin(15.*y-.32)+.006*cos(26.*y);
  float yaw=vObjPos.x;
  vec3 bend=.064*yaw*(1.+yaw*yaw)*uAtlAcross;
  // A door skin curves into the belt line and sill. A perfectly flat
  // side would project one nearby office as a square across both doors.
  float door=smoothstep(.54,.93,abs(dot(panel,uAtlAcross)))*(1.-tail);
  float shoulder=(y-.82)*.138+.017*sin(13.1*y+.17*vObjPos.z);
  bend.y+=(bulge*tail+shoulder*door)*(1.-abs(panel.y));
  bend+=uAtlBack*(vObjPos.z*.027);
  vec3 n=normalize(panel+bend*varnish*${glass?'.52':'1.'});
  float incidence=clamp(dot(toCamera,n),0.,1.);
  vec3 outRay=reflect(-toCamera,n);
  vec4 cover=textureLod(uAtlBlock,.5+(p.xz-uAtlCentre)/256.,5.65);
  float shelter=min(1.,cover.r*1.4+cover.g*.76);
  vec4 finish=atlFinish(p,outRay,incidence,${glass?'1.':'0.'},shelter);
  float shade=clamp(.12+.66*finish.a+.24*shelter,0.,.96);
  reflectedLight.indirectDiffuse *= vec3(1.-.34*shelter)*(1.-.16*varnish);
  reflectedLight.indirectSpecular *= 1.-shade*varnish;
#ifdef USE_CLEARCOAT
  clearcoatSpecularIndirect *= 1.-shade*varnish;
#endif
  reflectedLight.indirectSpecular += varnish*finish.rgb;
  ${glass?`
  // Tinted safety glass. Thin defroster wires fade before they become
  // subpixel lines. Exclude the lamps and the front and side glass.
  float lens=smoothstep(.001,.035,vLampE.r);
  float cabin=smoothstep(.78,.94,y)*smoothstep(.21,.45,vSurf.y)*(1.-lens);
  float row=y*28.;
  float span=max(.001,fwidth(row));
  float wire=(1.-smoothstep(.011,.017+.44*span,abs(fract(row)-.5)))*(1.-smoothstep(.26,.8,span));
  wire*=cabin*smoothstep(.7,1.05,vObjPos.z)*(1.-smoothstep(.39,.66,abs(yaw)));
  diffuseColor.a=mix(diffuseColor.a,min(.88,.27+diffuseColor.a),cabin);
  diffuseColor.a*=1.-.48*lens;
  reflectedLight.indirectSpecular*=1.-.64*lens;
  reflectedLight.indirectDiffuse += wire*vec3(.086,.033,.015)*(1.-.92*uAtlNight);
  reflectedLight.indirectSpecular*=1.-.46*wire;`:`
  // Close to the wheels the paint receives less sky. Bare brushed metal
  // picks up a thin cold edge instead of a white reflection on the pipes.
  float sill=1.-smoothstep(.32,.88,y);
  reflectedLight.indirectSpecular*=1.-.57*sill;
  reflectedLight.indirectDiffuse*=1.-.33*sill;
  float metal=step(.72,vSurf.y)*(1.-vPaint);
  reflectedLight.indirectSpecular*=1.-.49*metal;
  reflectedLight.indirectDiffuse+=diffuseColor.rgb*vPaint*mix(.052,.092,uAtlNight);
  reflectedLight.indirectSpecular+=metal*vec3(.016,.020,.024)*(.56+.44*abs(n.y));
  // Die-cut chrome marks, on the rear only. The pickup already has a
  // raised modelled nameplate. Project the smaller trim emblems onto
  // each model's own curved panel without offset geometry or z-fighting.
  vec2 dx=dFdx(vObjPos.xy), dy=dFdy(vObjPos.xy);
  if (vObjPos.z>2.06 && dot(panel,uAtlBack)>.72) {
    vec2 badge=vObjPos.xy-uAtlTrim.yz;
    vec2 name=vObjPos.xy-vec2(0.,uAtlTrim.x);
    bool mark=abs(name.x)<.279 && abs(name.y)<.049 && uAtlTrim.x>0.;
    if(mark || (abs(badge.x)<.104 && abs(badge.y)<.037)){
      vec2 scale=mark?vec2(1.81,2.62):vec2(4.85,3.28);
      vec2 st=mark?name*scale+vec2(.5,.375):badge*scale+vec2(.5,.13);
      vec4 ink=textureGrad(uAtlTag,st,dx*scale,dy*scale);
      float bevel=smoothstep(-.007,.012,mark?name.y:badge.y);
      vec3 sheen=ink.rgb*mix(vec3(.42,.45,.52),vec3(1.,.995,.92),bevel);
      reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,sheen*(.52-.43*uAtlNight),ink.a);
      reflectedLight.indirectSpecular*=1.-.65*ink.a;
    }
    float dist=length(vec2(min(abs(abs(yaw)-.319),abs(abs(yaw)-.661)),y-uAtlTrim.w));
    float aa=min(.007,.5*length(dx+dy));
    float ring=1.-smoothstep(.001,.003+aa,abs(dist-.013));
    reflectedLight.indirectDiffuse*=1.-ring*.7;
    reflectedLight.indirectSpecular*=1.-ring*.86;
  }
  if(vehId==8.) reflectedLight.indirectSpecular*=.07;`}
}
`);
  };
  m.customProgramCacheKey=()=>cache()+'|atl-local-reflection';
  m.needsUpdate=true;
}

function wheelMaterial(m,U) {
  // The cabin and all four wheels share the unpainted parts material.
  // Allow the wheel wells to obscure most of the sky in the polished
  // spokes, then return a blurred reflection from the actual street.
  const prev=m.onBeforeCompile, key=m.customProgramCacheKey.bind(m);
  m.onBeforeCompile=function(s,renderer) {
    prev.call(this,s,renderer);
    Object.assign(s.uniforms,U);
    const hook='#include <aomap_fragment>';
    if (!s.fragmentShader.includes(hook)) throw Error('Missing Atlanta wheel lighting stage');
    s.fragmentShader=s.fragmentShader
      .replace('#include <common>', '#include <common>\n'+SKYLINE)
      .replace(hook,hook+`
{
  vec3 p=cameraPosition-vViewPosition*mat3(viewMatrix);
  float above=p.y-uAtlEye.y+1.12;
  float under=1.-smoothstep(.33,.91,above);
  float metal=smoothstep(.68,.99,vSurf.y);
  vec3 ray=reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
  vec4 city=reflectedStreet(ray,2.35);
  float edge=smoothstep(-.64,.04,ray.y);
  vec3 returnLight=city.rgb*vec3(.49,.52,.53)+(.08+.21*edge)*(1.-city.a)*vec3(.78,.89,1.)*(1.-.91*uAtlNight);
  reflectedLight.indirectSpecular*=mix(.63,.21,metal)*(1.-.46*under);
  reflectedLight.indirectSpecular+=returnLight*metal*diffuseColor.rgb;
  reflectedLight.directSpecular*=1.-.18*metal;
  reflectedLight.indirectDiffuse*=.78-.42*under;
  if (vehId==3.) reflectedLight.indirectSpecular*=.34;
}
`);
  };
  m.customProgramCacheKey=()=>key()+'|atl-wheel';
  m.needsUpdate=true;
}

export function neighborhoodReflection(game, skyLight) {
  const { world, desk }=game;
  const probe=panorama(game), tag=plateTexture();
  const atmo=world.atmo;
  const heads=Array.from({length:4},()=>new Vector4());
  const lamps=world.props?.lampHeads || [];
  const distances=new Float32Array(heads.length),near=[];
  const lampEye=new Vector3(1e6,0,0);
  function updateLamps() {
    // Refresh the shortlist once a block. The closest lamps then stay on
    // the body as the camera swings round it, even outside the frustum.
    if (lampEye.distanceToSquared(eye)>256) {
      lampEye.copy(eye);
      near.length=0;
      for (const a of lamps) if ((a[0]-eye.x)**2+(a[2]-eye.z)**2 < 54*54) near.push(a);
    }
    distances.fill(38*38);
    for(const v of heads)v.w=0;
    for(const a of near) {
      const d=(a[0]-eye.x)**2+(a[2]-eye.z)**2;
      if (d>=distances[3]) continue;
      let n=3;
      while(n>0&&distances[n-1]>d) {
        distances[n]=distances[n-1];
        heads[n].copy(heads[n-1]);n--;
      }
      distances[n]=d;
      heads[n].set(a[0],a[1],a[2],(a[3]??1)*(1-d/(38*38)));
    }
  }
  const U={
    uAtlBlock: skyLight.uniforms.uAtlBlock, uAtlCentre: skyLight.uniforms.uAtlCentre,
    uAtlBack:{value:new Vector3()}, uAtlAcross:{value:new Vector3()}, uAtlHead:{value:heads},
    uAtlView:{value:probe.texture},uAtlBlur:{value:desk?1.54:1.18},uAtlNight:{value:0},
    uAtlEye:{value:new Vector3()},uAtlTag:{value:tag.map},uAtlTrim:{value:new Vector4()},
  };
  const eye=U.uAtlEye.value;
  let car;
  return {
    uniforms:U,probe,
    update(player) {
      U.uAtlNight.value=atmo.darkness;
      if(!player?.visual)return;
      if (player!==car) {
        car=player;
        U.uAtlTrim.value.fromArray(tag.write(car.def.id));
        paintMaterial(car.visual.materials.body,U,false);
        paintMaterial(car.visual.materials.glass,U,true);
        wheelMaterial(car.visual.materials.plain,U);
      }
      if (!car.root.visible)return;
      U.uAtlBack.value.set(0,0,1).applyQuaternion(car.root.quaternion);
      U.uAtlAcross.value.set(1,0,0).applyQuaternion(car.root.quaternion);
      eye.copy(car.root.position);eye.y+=1.12;
      updateLamps();
      probe.update(eye);
    },
    dispose(){probe.dispose();tag.map.dispose();},
  };
}
