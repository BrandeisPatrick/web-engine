import { FACADE, WIN_RECTS } from '@vibe/engine/world';

// Use the dimensions of the actual opening, including when a vertical
// ribbon of windows runs the full height of the building.
const officeOpenings = [FACADE.RIBBON, FACADE.VERTICAL, FACADE.OFFICE_MODERN].map(id => {
  const [x0,x1,y0,y1]=WIN_RECTS[id][0];
  return `if (layer==${id}.) {
    office=true;
    vec2 span=vec2(${(x1-x0).toFixed(4)},${(y1-y0).toFixed(4)});
    local=(local-vec2(${x0.toFixed(4)},${y0.toFixed(4)}))/span;
    roomPixel/=span;
  }`;
}).join(' else ');

// Bring down the brightness of a bare lamp seen through a window. A roller
// shade, furnishings and the wall returns each block a different part of the
// room. These are inside the existing window openings, after the parallax room
// and before tone mapping. Nearby glass samples the same street data as
// the wall lighting. It needs no new maps, geometry or reflection pass.
const GLAZING = /* glsl */`
{
  bool curtain = fMode == 7;
  vec2 bay = vFuv * vec2(curtain ? .5 : 1.,1.);
  vec2 size = max(fwidth(bay),vec2(.0001));
  float limit = max(size.x,size.y);
  bool retail = fMode == 0 && vFuv.y < 1. && vInfo.y >= 7.5 && vInfo.y < 8.5;
#ifdef FACADE_SHOPS
  retail = retail || (fMode == 2 && vInfo.x > 7.5 && vInfo.x < 8.5); // a shop window near the car: its shop and its light are painted (world/ShopWindows.js)
#endif
  if (!retail && (curtain || fMode == 0 || fMode == 2)) {
    vec3 e = max(fEmis,vec3(0.));
    // Preserve the colour of a room as it gets brighter. The shoulder of
    // the curve is continuous from a soft glow up to the ceiling lights.
    float level = dot(e,vec3(.213,.715,.072));
    float lit = smoothstep(.014,.17,level);
    float core = mix(1.,.69/(1.+.49*level),lit);
    float nearRoom = 1.-smoothstep(.039,.148,limit);
    float angle = smoothstep(.07,.49,-fRt.z);
    if (nearRoom > 0. && level > .0001) {
      vec2 f=fract(bay);
      vec2 id=floor(bay)+vInfo.z*vec2(113.,71.);
      float plan=fHash(id+1.73), side=fHash(id+8.57);
      // A little parallax on a partition just inside the window. Fade the
      // edge across at least one pixel, even at a grazing angle.
      vec2 dir=fRt.xy/max(.32,-fRt.z);
      vec2 p=f+dir*vec2(.071,.096);
      if (side>.5) p.x=1.-p.x;
      vec2 w=.009+size*1.5;
      float wall=.11+plan*.22;
      float returnWall=1.-smoothstep(wall-w.x,wall+w.x,p.x);
      float corner=1.-smoothstep(.022,.22,min(p.x,1.-p.x));
      float sill=1.-smoothstep(.08,.38,p.y);
      float shade = smoothstep(.65,.956,p.y);
      float desk=1.-smoothstep(.31-w.y,.34+w.y,p.y);
      float width=.09+.12*side;
      float monitor=(1.-smoothstep(width-w.x,width+w.x,abs(p.x-.55)));
      monitor*=1.-smoothstep(.48-w.y,.52+w.y,p.y);
      float join=max(desk,monitor)*smoothstep(.42,.55,side);
      float furniture=max(.61*join,.54*returnWall);
      float bevel=.54*corner+.53*sill+.27*shade;
      float lamp=1.-smoothstep(.04,.68,length((p-vec2(.5,.57))*vec2(1.2,1.)));
      float room=(.64+.44*lamp)*(1.-min(.76,.12+bevel))*(1.-furniture);
      float reveal=nearRoom*angle;
      core*=mix(1.,room,reveal);
      // A cool daylight tint in the upper panes. Attenuate only the
      // near field, before the kit averages distant windows together.
      if (fGlass>.5) {
        fSpec*=mix(vec3(1.),vec3(.88,1.,1.13),reveal);
        fCol*=mix(vec3(1.),vec3(.74,.93,1.1),reveal*fDay);
      }
    }
    fEmis*=core;
#ifdef ATL_WINDOW_FIELD
    // A reflection across the street, anchored to the wall. Use one
    // parallel plane for the opposite bays so reflections slide behind
    // the mullions. Measure the footprint before branching on the glass.
    vec3 along=fTv*mat3(viewMatrix);
    vec2 across=vec2(dot(vWPos,along),vWPos.y)
      + fRt.xy*(21./max(.25,-fRt.z));
    vec2 blockUv=across/vec2(3.34,3.74);
    vec2 foot=max(fwidth(blockUv),vec2(.018));
    // The 128 m half field can lag the camera by 22 m. Fade before
    // the 43 m and 62 m rays reach the border, including the mip margin.
    float distanceToPane=length(vViewPosition);
    float weight=nearRoom*(1.-smoothstep(39.,59.,distanceToPane));
    if(fGlass>.5 && weight>.001){
      // Follow the reflected ray above the street. Trees and buildings
      // get their positions and heights from the live neighbourhood.
      vec3 ray=reflect(fRd,fNg)*mat3(viewMatrix);
      vec2 origin=atlCoord(vWPos.xz);
      vec2 stepUv=ray.xz/256.;
      vec4 closeLot=textureLod(uAtlBlock,origin+stepUv*9.,1.2);
      vec4 lot=textureLod(uAtlBlock,origin+stepUv*18.,1.7);
      vec4 front=textureLod(uAtlBlock,origin+stepUv*29.,2.1);
      vec4 back=textureLod(uAtlBlock,origin+stepUv*43.,2.5);
      vec4 h=max(vec4(.1),vWPos.y+ray.y*vec4(9.,18.,29.,43.));
      vec4 roofs=vec4(closeLot.r,lot.r,front.r,back.r)-h/(h+12.);
      vec4 buildings=smoothstep(vec4(-.09),vec4(.04),roofs);
      float city=max(max(buildings.x,buildings.y),max(buildings.z,.89*buildings.w));
      vec3 treetops=vec3(closeLot.a,lot.a,front.a)*32.-h.xyz;
      vec3 leaves=smoothstep(vec3(-1.7),vec3(2.),treetops)*vec3(closeLot.g,lot.g,front.g);
      float crown=max(leaves.r,max(leaves.g,leaves.b));
      float above=smoothstep(-.13,.08,ray.y);
      float blue=smoothstep(-.02,.66,ray.y);
      vec3 dusk=mix(vec3(.022,.027,.051),vec3(.008,.013,.029),blue);
      vec3 day=mix(vec3(.24,.32,.43),vec3(.076,.161,.28),blue);
      vec3 sky=mix(dusk,day,fDay);
      vec2 clouds=vec2(ray.x*9.+ray.z*6.,ray.y*38.);
      float veil=smoothstep(.36,.73,fVn(clouds)+.19*fVn(2.7*clouds));
      sky+=veil*mix(vec3(.032,.026,.029),vec3(.13,.12,.1),fDay);
      vec4 remote=textureLod(uAtlBlock,origin+stepUv*62.,2.25);
      float remoteH=max(1.,vWPos.y+62.*ray.y);
      float range=1.-smoothstep(28.,39.,distanceToPane);
      city=max(city,.8*range*smoothstep(-.08,.035,remote.r-remoteH/(remoteH+12.)));
      // Windows across the road are a filtered suggestion. Suppress
      // individual lights as soon as a pixel spans more than one bay.
      vec2 cell=floor(blockUv);
      vec2 border=abs(fract(blockUv)-.5);
      vec2 opening=1.-smoothstep(vec2(.30,.25)-foot,vec2(.30,.25)+foot,border);
      float lights=smoothstep(.47,.82,.72*fHash(cell+8.6)+.28*fHash(vec2(cell.y,5.)));
      float fade=smoothstep(.1,.45,max(foot.x,foot.y));
      float lamp=mix(opening.x*opening.y*lights,.092,fade);
      vec3 face=mix(vec3(.007,.011,.021)+vec3(.089,.061,.043)*lamp,
        vec3(.071,.081,.101)*(1.-.56*opening.x*opening.y*(1.-fade)),fDay);
      vec3 colour=mix(sky,face,city);
      colour=mix(colour,vec3(.004,.007,.011)+fDay*vec3(.018,.043,.022),crown);
      colour=mix(vec3(.009,.011,.016)*(.69+fDay),colour,above);
      // Keep the seal and bottom sill distinct from the glass. Leave
      // daylight coming through rooms and the lit blinds intact.
      vec2 dir=fRt.xy/max(.25,-fRt.z);
      vec2 uv=fMode==0 ? vFuv+dir*vec2(.06,.05) : vFuv;
      vec2 local=fract(uv);
      float layer=fMode==0 && vFuv.y<1. && vInfo.y>=0. ? vInfo.y : vInfo.x;
      bool office=false;
      vec2 roomPixel=size;
      if(!curtain){
        ${officeOpenings}
      }
      float edge=smoothstep(.01,.105,min(local.x,1.-local.x));
      float pane=edge*(.18+.82*smoothstep(.06,.27,local.y));
      float seed=fHash(floor(uv)+31.*vInfo.z);
      float amount=weight*pane*(1.-.84*lit)*(.36+.41*(1.-angle))*(.46+.62*seed);
      fEnv*=1.-amount*(.24+.51*max(city,crown));
      fEmis+=colour*amount*(1.-.52*fDay);
      if(curtain || office){
        vec2 p=(curtain?fract(bay):local)+dir*vec2(.12,.15);
        vec2 w=.004+1.05*roomPixel;
        // A strip of hallway through the far side, with warm perimeter
        // light falling across the upper returns and a dark sill.
        float plan=fHash(floor(curtain?bay:uv)+73.*vInfo.z+.641);
        if(plan>.49)p.x=1.-p.x;
        float wall=smoothstep(.07,.22,p.x)*(1.-smoothstep(.68,.9,p.x));
        float depth=smoothstep(.18,.58,p.y)*(1.-smoothstep(.72,.92,p.y));
        float end=1.-smoothstep(.057-w.x,.057+w.x,abs(p.x-.68));
        float ceiling=1.-smoothstep(.012,.012+w.y,abs(p.y-.81));
        float glow=wall*(.31*depth+.61*end*depth+.64*ceiling);
        // The shelf sits closer to the eye than the hallway, so its
        // silhouette moves over the reflected street at a different rate.
        vec2 nearPlane=p-dir*vec2(.067,.084)*vec2(plan>.49?-1.:1.,1.);
        float counter=1.-smoothstep(.24-w.y,.24+w.y,nearPlane.y);
        float screen=1.-smoothstep(.119-w.x,.119+w.x,abs(nearPlane.x-.46));
        screen*=1.-smoothstep(.109-w.y,.109+w.y,abs(nearPlane.y-.362));
        float furniture=max(counter,.91*screen)*smoothstep(.22,.46,plan);
        glow*=1.-.92*furniture;
        vec3 hue=mix(vec3(.15,.086,.037),vec3(.071,.102,.155),smoothstep(.45,.63,plan));
        vec3 hall=hue*glow*(.27+1.09*smoothstep(.21,.49,plan))*(.95+.05*fDay);
        // Closed blinds pick up room spill. Filter the narrow slats
        // at the pixel scale to avoid crawling bright lines in motion.
        float drop=.14+.74*seed;
        float shade=smoothstep(.72,.88,seed)*smoothstep(1.-drop-w.y,1.-drop+w.y,local.y);
        float slats=fPulse(local.y*24.,.21,max(roomPixel.y*25.,.025));
        vec3 blind=hue*(.18+slats*.085)*(.73+fDay);
        vec3 interior=mix(hall,blind,shade);
        float detail=1.-smoothstep(.05,.145,max(roomPixel.x,roomPixel.y));
        float open=weight*pane*detail*(.33+.67*angle)*(1.-lit);
        fEmis+=open*interior;
        float rail=1.-smoothstep(.006,.006+w.y,abs(local.y-.735));
        fEmis*=1.-.86*rail*weight*edge*detail*(1.-.6*lit);
      }
    }
#endif
  }
}
`;

export function glazing(mats) {
  if (!mats) return;
  for (const m of [mats.facade, mats.windows, mats.relief]) {
    if (!m || m.userData.atlGlass) continue;
    m.userData.atlGlass = true;
    const prev=m.onBeforeCompile, key=m.customProgramCacheKey.bind(m);
    m.onBeforeCompile=function (s,renderer) {
      prev.call(this,s,renderer);
      const hook='diffuseColor.rgb *= fCol;';
      if (!s.fragmentShader.includes(hook)) throw Error('Missing Atlanta facade finish stage');
      s.fragmentShader=s.fragmentShader.replace(hook,(m.userData.atlBlock?'#define ATL_WINDOW_FIELD\n':'')+GLAZING+hook);
    };
    m.customProgramCacheKey=()=>key()+'|atl-glass';
    m.needsUpdate=true;
  }
}
