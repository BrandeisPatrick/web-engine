// Bring down the brightness of a bare lamp seen through a window. A roller
// shade, furnishings and the wall returns each block a different part of the
// room. These are inside the existing window openings, after the parallax room
// and before tone mapping. No new meshes, light sources, or texture lookups.
const GLAZING = /* glsl */`
{
  bool curtain = fMode == 7;
  vec2 bay = vFuv * vec2(curtain ? .5 : 1.,1.);
  vec2 size = max(fwidth(bay),vec2(.0001));
  float limit = max(size.x,size.y);
  bool retail = fMode == 0 && vFuv.y < 1. && vInfo.y >= 7.5 && vInfo.y < 8.5;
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
      s.fragmentShader=s.fragmentShader.replace(hook,GLAZING+hook);
    };
    m.customProgramCacheKey=()=>key()+'|atl-glass';
    m.needsUpdate=true;
  }
}
