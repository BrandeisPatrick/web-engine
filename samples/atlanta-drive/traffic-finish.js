import { fleetTags, tagSurface } from './tags.js';

// The nearest traffic can share the driver's hemispherical reflection.
// Keep one surface per family of instances, including their original
// wheel transforms, brake and indicator values and distance switches.
const ROAD_COAT = /* glsl */`
uniform sampler2D uAtlView;
uniform sampler2D uAtlBlock;
uniform sampler2D uAtlTrafficTag;
uniform vec2 uAtlCentre;
uniform vec3 uAtlEye, uAtlSunDir;
uniform float uAtlNight;
varying vec4 vAtlVehicle;
`;
const ROAD_LIGHT = /* glsl */`
{
  vec3 toEye=vViewPosition*mat3(viewMatrix);
  vec3 surface=cameraPosition-toEye;
  vec3 delta=surface-uAtlEye;
  float range=length(delta);
  float nearCar=1.-smoothstep(12.,39.,range);
  if(range<43.) {
    vec3 n=normal*mat3(viewMatrix);
    vec2 axis=vAtlVehicle.xy;
    float y=vObjPos.y;
    // Stamped body panels roll out at the shoulder and back in at
    // the sill. Bend the reflection in each instance's local frame.
    float pane=max(0.,vAtlVehicle.z);
    float lens=clamp(-vAtlVehicle.z,0.,1.);
    float coat=max(vPaint,pane);
    vec3 bend=vec3(0.);
    bend.xz=vec2(axis.y,-axis.x)*vObjPos.x*(.15+.09*abs(vObjPos.x))+axis*.026*vObjPos.z;
    bend.y=(1.-abs(n.y))*(.38*(y-.68)+.064*sin(y*13.7)-.036*cos(y*23.));
    vec3 metal=normalize(n+bend*coat*mix(1.,.26,pane));
    vec3 v=normalize(toEye);
    vec3 r=reflect(-v,metal);
    float edge=pow(1.-clamp(dot(metal,v),0.,1.),4.);
    vec3 ray=normalize(r+clamp(.026*delta,vec3(-.49),vec3(.49)));
    vec2 uv=.5+.443*ray.xz/max(.08,1.+ray.y);
    float width=clamp(.66+length(fwidth(ray))*8.,.69,3.5);
    vec2 tap=vec2(.52,.31)*width/vec2(textureSize(uAtlView,0));
    vec4 street=.5*(textureLod(uAtlView,uv+tap,0.)+textureLod(uAtlView,uv-tap,0.));
    float above=smoothstep(-.1,.08,ray.y);
    vec4 shadow=textureLod(uAtlBlock,.5+(surface.xz-uAtlCentre)/256.,5.);
    float shelter=min(1.,1.4*shadow.r+.75*shadow.g);
    float light=clamp(.5+.5*dot(ray,uAtlSunDir),0.,1.);
    vec3 sky=mix(vec3(.26,.45,.76),vec3(1.13,1.01,.82),light*light);
    float day=1.-uAtlNight;
    vec3 world=street.rgb+sky*(.36+.43*(1.-ray.y))*day*(1.-street.a);
    vec3 base=vec3(.055,.064,.078)*(.22+.78*day)*(1.-.64*shelter)*smoothstep(-.67,-.02,r.y);
    vec3 colour=mix(base,world,above);
    float shadowed=(1.-smoothstep(.15,.84,y))*.21+shelter*.155;
    float blend=nearCar*(1.-.62*uAtlNight);
    float cut=nearCar*coat*(.45+.46*mix(1.,street.a,above));
    reflectedLight.indirectDiffuse*=1.-blend*min(.82,shadowed+.225*coat);
    reflectedLight.directDiffuse*=1.-blend*.093*coat;
    reflectedLight.indirectDiffuse+=diffuseColor.rgb*blend*(.035+.032*smoothstep(.42,1.,y))*vPaint;
    reflectedLight.indirectSpecular*=1.-cut;
#ifdef USE_CLEARCOAT
    clearcoatSpecularIndirect*=1.-cut;
#endif
    reflectedLight.indirectSpecular+=colour*blend*coat*(.19+.32*edge)*mix(1.,.44,pane);
    // The sim still sets the brake and emergency signals.
    if(vehId==8.) reflectedLight.indirectSpecular*=1.-nearCar*.92;
    float lower=1.-smoothstep(.26,.58,y);
    float exhaust=nearCar*lower*smoothstep(.98,1.67,vObjPos.z)*(1.-vPaint);
    reflectedLight.indirectSpecular*=1.-.79*exhaust;
    reflectedLight.directSpecular*=1.-.57*exhaust;
    reflectedLight.indirectDiffuse*=1.-.64*exhaust;
    reflectedLight.directDiffuse*=1.-.54*exhaust;
    if(lens>.01) {
      reflectedLight.indirectSpecular*=1.-nearCar*.65;
      reflectedLight.indirectDiffuse*=1.-nearCar*.3;
    }
#ifdef ATL_GLASS
    diffuseColor.a=mix(diffuseColor.a,min(.88,diffuseColor.a+.27),nearCar*pane);
#endif
  }
}
`;

// Restrict the running light to the outer clusters. Even with the sun
// down the high centre lamp only lights up under braking. Values between
// the integer lamp codes are the moulded falloff across each reflector.
const TAIL_LIGHTS = /* glsl */`
if(aLamp>1.5 && aLamp<2.5){
  bool stopOnly=position.y>1.07 && abs(position.x)<.34;
  float cell=pow(max(0.,1.-2.*abs(aLamp-2.)),1.25);
  float guide=smoothstep(.42,.8,color.r);
  float marker=mix(.32,.70,guide)+uDark*mix(.21,.37,guide);
  marker*=mix(.34,1.,smoothstep(.34,.52,position.y));
  float bulb=(stopOnly?0.:marker)+aBrake*(1.52+.53*uDark);
  vLampE=vec3(1.,.015,.006)*cell*bulb;
}
`;

export function trafficFinish(traffic, uniforms, desk) {
  if (!traffic?.materialHD && !traffic?.parkedMatHD) return;
  const { materialHD, glassHD, parkedMatHD, parkedGlassHD }=traffic;
  if ((materialHD||parkedMatHD).userData.atlTraffic) return;
  const marks=fleetTags(desk);
  for (const m of [materialHD, glassHD, parkedMatHD, parkedGlassHD]) {
    if (!m || m.userData.atlTraffic) continue;
    m.userData.atlTraffic=true;
    const previous=m.onBeforeCompile, key=m.customProgramCacheKey.bind(m);
    const glass=m===glassHD || m===parkedGlassHD;
    const moving=m===materialHD || m===glassHD;
    m.onBeforeCompile=function(s, renderer) {
      previous.call(this,s,renderer);
      s.uniforms.uAtlTrafficTag={value:marks};
      for (const name of ['uAtlView','uAtlBlock','uAtlCentre','uAtlEye','uAtlSunDir','uAtlNight']) s.uniforms[name]=uniforms[name];
      const anchor='#include <aomap_fragment>', setup='vObjPos = position;';
      const tag='diffuseColor.rgb *= vehT.rgb * 4.0;';
      if (!s.fragmentShader.includes(anchor) || !s.vertexShader.includes(setup) || !s.fragmentShader.includes(tag)) throw Error('Missing traffic surface');
      s.vertexShader=s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vAtlVehicle;')
        .replace(setup,setup+`
// Do not index by draw order. Each car keeps its paint as it changes level.
float plateId=mod(floor(dot(tintC,vec3(1295.,367.,1783.))),32.);
float pane=(aSurf.x<.065 && aSurf.y<.78 && aLamp<.5) ? 1. : 0.;
vAtlVehicle=vec4(instanceMatrix[2].xz,(aLamp>.5 && aLamp<3.5) ? -1. : pane,plateId);
`+(moving?TAIL_LIGHTS:''));
      s.fragmentShader=s.fragmentShader.replace('#include <common>', '#include <common>\n'+ROAD_COAT+(glass?'#define ATL_GLASS\n':''))
        .replace(tag,tagSurface(tag,true))
        .replace(anchor,anchor+ROAD_LIGHT);
    };
    m.customProgramCacheKey=()=>key()+'|atl-traffic-coat';
    m.needsUpdate=true;
  }
  return marks;
}
