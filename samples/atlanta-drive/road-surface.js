// The city after a shower. Vary the water film over the same asphalt, joints
// and wheel paths that dry out underneath it. Position is in metres, measured
// from the map origin so moving the player to a new start cannot move a puddle.
import { Vector3, Vector4 } from 'three';
import { PRINTS } from './spray.js';

const HELPERS = /* glsl */`
uniform float uAtlFilm;
uniform vec3 uAtlOrigin;
uniform vec4 uAtlRear[2];
uniform vec4 uAtlCar;
uniform vec3 uAtlAxis;
uniform sampler2D uAtlStreetView;

float atlRandom(vec2 p) {
  vec3 v = fract(p.xyx * vec3(.1031, .0973, .1099));
  v += dot(v, v.yzx + 33.33);
  return fract((v.x + v.y) * v.z);
}
float atlRainNoise(vec2 p) {
  vec2 i = floor(p), t = fract(p);
  t = t*t*(3.-2.*t);
  return mix(mix(atlRandom(i), atlRandom(i+vec2(1.,0.)), t.x),
             mix(atlRandom(i+vec2(0.,1.)), atlRandom(i+1.), t.x), t.y);
}
`;

// Soften only the driver's low beam where it first touches the ground.
// The single spot (mobile and dusk) has no near attenuation. The cluster
// version at night already has an axial shield. Both use the same position,
// and this road material leaves the other spots and all sun light alone.
const HEADLIGHT = /* glsl */`
uniform vec4 uAtlTracks;
uniform vec4 uAtlMarks[${2*PRINTS}];
// The water between stones carries an elongated return from each real
// lamp. Evaluate it with the light's existing cone, fade and cut-off.
vec3 atlWetAxis, atlWetNormal, atlWetCross;
vec3 atlSpark = vec3(0.);
float atlGloss;
void atlSource(IncidentLight hit) {
  if (!hit.visible || atlGloss<=.001) return;
  vec3 d=hit.direction-atlWetNormal;
  vec2 offset=vec2(dot(d,atlWetAxis),dot(d,atlWetCross));
  float drop=dot(d,d);
  vec2 q=offset*vec2(26.,4.8);
  float fall=1./(1.+dot(q,q)+drop*6.);
  atlSpark+=min(hit.color,vec3(12.))*fall*fall;
}
#if NUM_POINT_LIGHTS > 0
void atlPoint(const in PointLight lamp, const in vec3 p, out IncidentLight hit) {
  getPointLightInfo(lamp,p,hit);
  atlSource(hit);
}
#define getPointLightInfo atlPoint
#endif
float atlHeadFalloff(vec3 lamp, vec3 receiver, bool singleSpot) {
  vec2 source = (cameraPosition + lamp * mat3(viewMatrix)).xz;
  vec2 tip = uAtlCar.xy-uAtlAxis.xy*(uAtlCar.w+.05);
  vec2 delta = source-tip;
  if (uAtlCar.z<=0. || dot(delta,delta)>.16) return 1.;
  float d = distance(lamp,receiver);
  float k = smoothstep(.84,5.4,d);
  return singleSpot ? k*k*mix(.056,1.,smoothstep(2.,9.7,d)) : k;
}
#if NUM_SPOT_LIGHTS > 0
void atlReadSpot(const in SpotLight lamp, const in vec3 p, out IncidentLight hit) {
  getSpotLightInfo(lamp,p,hit);
  if (hit.visible) hit.color *= atlHeadFalloff(lamp.position,p,true);
}
#define getSpotLightInfo atlReadSpot
#endif
#ifdef ENGINE_CLUSTERED
void atlReadCluster(const in EngineClLight lamp, const in vec3 p, out IncidentLight hit) {
  engineClLightInfo(lamp,p,hit);
  if (lamp.spot && hit.visible) hit.color *= atlHeadFalloff(lamp.position,p,false);
  atlSource(hit);
}
#define engineClLightInfo atlReadCluster
#endif
`;

const FILM = /* glsl */`
vec3 atlLocal = cameraPosition - vViewPosition * mat3(viewMatrix);
vec2 atlMap = atlLocal.xz + uAtlOrigin.xz;
vec2 atlP = mat2(.8, -.6, .6, .8) * atlMap;
float atlPatch = atlRainNoise(atlP * .137) * .34 + atlRainNoise(atlMap * .54) * .36
  + atlRainNoise(atlP * 1.32) * .19 + atlRainNoise(atlMap * 4.15) * .11;
float atlDry = 1. - uAtlFilm;
float atlDamp = 0., atlPool = 0., atlSeal = 0.;
float atlContact=0.;
`;

const ROAD = /* glsl */`
{
  // Water collects near the pan, along the lane and in low patches.
  float hw = vRoad.z;
  float edge = hw - abs(vRoad.x);
  float gutter = step(1., hw) * (1.-smoothstep(.12,1.58,abs(edge-.46)));
  float lanes = max(1.,vRoad2.x);
  float lw = max(2.5, (2.*(hw-vRoad.w)-vRoad3.z-vRoad3.w)/lanes);
  float tyre = abs(abs(fract((vRoad.x+hw-vRoad3.z-vRoad.w)/lw)-.5)-.24);
  float tracks = (1.-smoothstep(.035,.129,tyre))*smoothstep(.36,1.6,edge);
  // Use the elevation of the binder and the longitudinal ruts as well as
  // the larger depressions. Keep the edge crisp near the car only.
  // Pitted aggregate breaks up fine islands of water and strips of thermoplastic.
  // Work in metre coordinates, integrating the tiny holes at a distance.
  float footprint=max(length(dFdx(atlMap)),length(dFdy(atlMap)));
  float close=1.-smoothstep(.018,.11,footprint);
  float chip=atlRainNoise(atlMap*23.3);
  float stone=atlRainNoise(atlP*8.7);
  float chips=(chip-.5)*close+(stone-.5)*(1.-smoothstep(.06,.28,footprint));
  float grain=clamp(chips+.52,.0,1.);
  float seams=1.-smoothstep(.004,.014+footprint*.3,abs(edge-.16));
  vec2 dragUV=vec2(vRoad.x*4.,vRoad.y*.22);
  float drag=atlRainNoise(dragUV);
  float sink=gutter*(.36+.64*stone)*(1.-smoothstep(.025,.33,footprint));
  float level = atlPatch+.116*gutter+.037*tracks-.031*rConc-.016*rPaint
    +.036*chips+.036*(drag-.5)*tracks
    +.030*rTrack-.027*rPatchK+clamp(-.016*rH,-.025,.056);
  // A freeway drains: it is laid to a fall with inlets at its barriers, and its traffic throws the
  // water off. The wide low patches stay on the streets, its own surface keeps to one tone.
  float drained = vRoad2.z<-.5 || (vRoad2.z>1.5 && vRoad2.z<3.5) ? 1. : 0.;
  level -= .78*(atlPatch-.45)*drained;
  float feather = .021+min(.107,fwidth(level)*.63);
  float bank = .561+.41*atlDry;
  atlPool = smoothstep(bank-feather,bank+feather,level)*smoothstep(.44,.76,uAtlFilm);
  atlDamp = uAtlFilm * (.28+.72*smoothstep(.20,.61,level));
  atlSeal = mix(.31*atlDamp,.884+.06*grain,atlPool);
  // Preserve legibility of the lane paint. Only the binder between
  // stones darkens completely, and the concrete takes up less water.
  float tint = mix(.62,.42,rConc)*(1.-.72*rPaint);
  diffuseColor.rgb *= (1.-tint*atlDamp)*(1.-.31*atlPool);
  float scar = smoothstep(.68,.91,grain)*close;
  float grit = 1.+.37*chips-.48*sink-.20*seams*close;
  diffuseColor.rgb *= mix(vec3(grit),vec3(.89,.835,.76)*(1.-.79*scar),rPaint);
  diffuseColor.rgb *= mix(vec3(1.),vec3(.79,.76,.69),rConc*(1.-rPaint));
  diffuseColor.rgb *= 1.-.20*tracks*drag;
  float wetRough = mix(.61,.27,clamp(level+.21*tracks,0.,1.))+.105*chips;
  wetRough += .033*rConc + .037*rPaint;
  float gloss = mix(roughnessFactor, wetRough, atlDamp);
  roughnessFactor = mix(gloss,.093+.047*grain,atlPool);
  // Disturb the water film at the actual contact points. A compressed
  // strip of wet asphalt appears briefly between two low ripples. The
  // undisturbed road returns as the print ages. Follow grades and keep
  // the two decks separate when one road crosses another.
  if (atlDamp>.02 && all(greaterThanEqual(atlLocal.xz,uAtlTracks.xy)) &&
      all(lessThanEqual(atlLocal.xz,uAtlTracks.zw))) {
    float track=0., ridge=0.;
    for(int side=0;side<2;side++) {
      vec4 a=uAtlMarks[side*${PRINTS}];
      for(int j=1;j<${PRINTS};j++) {
        vec4 b=uAtlMarks[side*${PRINTS}+j];
        if(a.w>=0. && b.w>=0.) {
          vec2 dir=b.xz-a.xz;
          float t=clamp(dot(atlLocal.xz-a.xz,dir)/max(.0001,dot(dir,dir)),0.,1.);
          vec4 q=mix(a,b,t);
          vec3 r=atlLocal-q.xyz;
          float wet=(1.-smoothstep(.09,1.62,q.w))*(1.-smoothstep(.12,.39,abs(r.y)));
          wet*=1.-smoothstep(float(${PRINTS}-3),float(${PRINTS}-1),float(j-1)+t);
          float d=length(r.xz)+.026*chips;
          float aa=min(.08,footprint);
          track=max(track,wet*(1.-smoothstep(.086,.158+aa,d)));
          ridge=max(ridge,wet*(1.-smoothstep(.015,.089+aa,abs(d-.163-.16*q.w))));
        }
        a=b;
      }
    }
    float tail=track*smoothstep(.17,.78,atlDamp);
    float flow=ridge*(1.-track)*atlDamp;
    atlPool*=1.-.94*tail;
    atlSeal*=1.-.79*tail;
    roughnessFactor=mix(roughnessFactor,.59+.1*grain,tail);
    roughnessFactor=mix(roughnessFactor,.18,.52*flow);
    diffuseColor.rgb*=(1.-.24*tail+.075*flow);
  }
  // Transparent contact shadows do not write the buffer used for
  // reflections. Mask the underside in the receiver itself, otherwise
  // a bright sign can show through the shadow between a pair of tires.
  if (uAtlCar.z>0.) {
    vec2 d=atlLocal.xz-uAtlCar.xy;
    float across=abs(dot(d,vec2(uAtlAxis.y,-uAtlAxis.x)));
    float along=dot(d,uAtlAxis.xy);
    float roadY=1.-smoothstep(.58,1.73,abs(atlLocal.y-uAtlAxis.z));
    vec2 q=vec2(across,abs(along))-uAtlCar.zw+.31;
    float margin=length(max(q,vec2(0.)))+min(max(q.x,q.y),0.)-.31;
    atlContact=roadY*(1.-smoothstep(-.27,.36,margin));
    roughnessFactor=mix(roughnessFactor,.87,atlContact*atlContact);
  }
}
`;

const PAVEMENT = /* glsl */`
{
  vec3 atlUp = vec3(0.,1.,0.);
  float facing = smoothstep(.80,.97,abs(dot(normalize(vNormal)*mat3(viewMatrix),atlUp)));
  atlPool = smoothstep(.68,.78,atlPatch-.24*atlDry)*uAtlFilm*facing;
  atlDamp = uAtlFilm * (.38 + .57*atlPatch) * facing;
  atlSeal = .28*atlDamp+.48*atlPool;
  float paver = atlRainNoise(atlMap*2.23);
  float grains = atlRainNoise(atlMap*15.);
  float near = 1.-smoothstep(.06,.18,length(fwidth(atlMap)));
  diffuseColor.rgb *= (.79+.26*(paver-.5)+.42*(grains-.5)*near)*(1.-.48*atlDamp-.16*atlPool);
  roughnessFactor = mix(mix(roughnessFactor,.39,atlDamp),.17,atlPool);
}
`;

const RELIEF = /* glsl */`
// Shallow water keeps the large slope and fills the fine grain first.
// Keep the normal used by the reflection pass in step with the color pass.
normal = normalize(mix(normal,nonPerturbedNormal,atlSeal));
#ifdef ENGINE_GBUFFER
  engineGbRoughness = roughnessFactor;
  engineGbN = normal;
#endif
`;

const REAR = /* glsl */`
vec3 upRoad = normalize(mix(normal,nonPerturbedNormal,.80));
vec3 roadEye = normalize(vViewPosition);
atlWetNormal = reflect(-roadEye,upRoad);
atlWetAxis = normalize(cross(upRoad,roadEye)+vec3(.00001));
atlWetCross = cross(atlWetAxis,atlWetNormal);
atlGloss = (.08*atlDamp*atlDamp+.14*atlPool)*(1.-atlContact);
atlGloss *= clamp(.92+(.38+atlPool)*(.5-roughnessFactor),.5,1.55);
// The real rear lamps remain visible in the road when they leave the screen.
// Stretch the reflection in the viewing direction on the rougher patches.
if (uAtlRear[0].w>0. && atlDamp>0.) {
  vec3 R = reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
  vec2 across = normalize(vec2(R.z,-R.x)+.00001);
  for (int i=0; i<2; i++) {
    vec3 toLight = uAtlRear[i].xyz-atlLocal;
    float l2 = dot(toLight,toLight);
    if (l2 < 30. && toLight.y>.07) {
      float behind=-dot(toLight.xz,uAtlAxis.xy);
      float reflectable=smoothstep(-.14,.46,dot(toLight.xz,R.xz))*
        smoothstep(-.33,.37,behind)*(1.-smoothstep(15.,30.,l2));
      float dx = dot(across,toLight.xz);
      float dy = toLight.y-R.y*sqrt(l2);
      float w = .15 + roughnessFactor*.38;
      float blur = .23+.135*sqrt(l2)+.58*roughnessFactor;
      float spec = 1./(1.+dx*dx/(w*w)+dy*dy/(blur*blur));
      float pool = spec*spec*(.37+1.02*atlPool)/(1.+.13*l2);
      totalEmissiveRadiance += vec3(1.,.023,.009)*pool*atlDamp*uAtlRear[i].w*reflectable;
    }
  }
}
`;

const RECEIVER = /* glsl */`
#ifndef ENGINE_GBUFFER
// Phones have no screen trace. Reuse the reflection panorama at the car,
// parallax corrected in the immediate lane, with a smooth handoff to sky.
if (uAtlCar.z>0. && atlPool>.001) {
  vec2 at=atlLocal.xz-uAtlCar.xy;
  float local=1.-smoothstep(12.,44.,length(at));
  vec3 view=normalize(vViewPosition);
  vec3 r=reflect(-view,normal)*mat3(viewMatrix);
  vec3 ray=normalize(r+vec3(at.x,0.,at.y)*.042);
  vec2 st=.5+.443*ray.xz/max(.6,1.+ray.y);
  vec2 d=vec2(.40,.65)/vec2(textureSize(uAtlStreetView,0));
  vec4 city=.5*(textureLod(uAtlStreetView,st+d,0.)+textureLod(uAtlStreetView,st-d,0.));
  float fresnel=.044+.8*pow(1.-clamp(dot(view,normal),0.,1.),4.);
  float reflectivity=local*atlPool*smoothstep(.0,.10,ray.y);
  reflectedLight.indirectSpecular*=1.-city.a*reflectivity*.89;
  reflectedLight.indirectSpecular+=city.rgb*fresnel*reflectivity*.69;
}
#endif
reflectedLight.directSpecular+=atlSpark*atlGloss;
reflectedLight.indirectSpecular *= 1.-.94*atlContact;
reflectedLight.indirectDiffuse *= 1.-.33*atlContact;
`;

function finish(material, uniforms, road) {
  const prev=material.onBeforeCompile, key=material.customProgramCacheKey.bind(material);
  material.onBeforeCompile=function(s,renderer) {
    prev.call(this,s,renderer);
    Object.assign(s.uniforms,uniforms);
    const rough='#include <metalnessmap_fragment>', light='#include <emissivemap_fragment>';
    if (!s.fragmentShader.includes(rough)||!s.fragmentShader.includes(light)) throw Error('Missing Atlanta pavement shader stage');
    s.fragmentShader=s.fragmentShader
      .replace('#include <common>', '#include <common>\n'+HELPERS)
      .replace(rough, FILM+(road?ROAD:PAVEMENT)+'\n'+rough)
      .replace(light, RELIEF+'\n'+light+'\n'+(road?REAR:''));
    if (road) {
      const lamps='#include <lights_pars_begin>', ao='#include <aomap_fragment>';
      if (!s.fragmentShader.includes(lamps) || !s.fragmentShader.includes(ao)) throw Error('Missing Atlanta road light stage');
      s.fragmentShader=s.fragmentShader.replace(lamps,lamps+'\n'+HEADLIGHT).replace(ao,ao+'\n'+RECEIVER);
    }
  };
  material.customProgramCacheKey=()=>key()+(road?'|atl-road-film':'|atl-paver-film');
  material.needsUpdate=true;
}

const LEVELS={damp:.82,wet:1,dry:0};

export function roadSurface({world,shell,params},reflection,tracks) {
  const rear=[new Vector4(),new Vector4()];
  const base=new Vector4(0,0,0,0), axis=new Vector3();
  const U={
    uAtlOrigin:{value:new Vector3(world.offset.x,0,world.offset.z)},
    uAtlFilm:reflection.uniforms.uAtlRain, uAtlRear:{value:rear}, uAtlCar:{value:base}, uAtlAxis:{value:axis},
    uAtlStreetView:reflection.uniforms.uAtlView,
    uAtlMarks:{value:tracks.points},uAtlTracks:{value:tracks.bounds},
  };
  finish(world.mat.road,U,true);
  U.uAtlFilm.value=LEVELS.damp;
  if (world.mat.walk) finish(world.mat.walk,U,false);
  shell.addSelect('pavement','Road surface',[['damp','Drying'],['wet','After rain'],['dry','Dry']]);
  const apply=key=>{
    U.uAtlFilm.value=LEVELS[key]??LEVELS.damp;
    if (!U.uAtlFilm.value) tracks.clear();
  };
  shell.settings.on('pavement', apply);
  const link=params.get('surface');
  if (Object.hasOwn(LEVELS,link)) {
    // A shared drive can open with different pavement without overwriting
    // the driver's saved setting. Re-selecting that same setting emits no
    // settings event, so honour the first actual selection as well.
    apply(link);
    const select=shell.rows.querySelector('#ui-shell-pavement');
    select.value=link;
    select.addEventListener('change',()=>apply(select.value),{once:true});
  }
  return {
    uniforms:U,
    update(player) {
      if (!player?.root.visible || !player.visual) { base.z=rear[0].w=rear[1].w=0;return; }
      const {root,spec,visual}=player;
      root.updateWorldMatrix(true,false);
      const pose=root.matrixWorld.elements;
      base.set(pose[12],pose[14],spec.width*.50,spec.length*.5);
      axis.set(pose[8],pose[10],pose[13]);
      const energy=(.10+world.atmo.darkness*.18)*(.78+visual.lamps.brake*2.28);
      for (let i=0;i<2;i++) {
        rear[i].set((i?1:-1)*(spec.width*.5-.20),.78,spec.length*.5,1).applyMatrix4(root.matrixWorld);
        rear[i].w=energy;
      }
    },
  };
}
