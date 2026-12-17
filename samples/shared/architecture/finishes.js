// Material IDs live in the unused first component of the plain, opaque
// facade vertices. Reuse the game's normal maps, lighting and shadow passes.
// The colour and normal detail below fades out as it approaches a pixel.
const surfaces = /* glsl */ `
float atlPattern = fMode == 3 ? -vInfo.x : fMode == 0 ? -vInfo.y : 0.0;
if (atlPattern >= 10.0) {
  float kind = atlPattern;
  vec2 p = kind == 10.0 || kind == 13.0 ? vWuv : vFuv;
  vec2 px = max(fwidth(p), vec2(0.0001));
  if (kind == 10.0 || kind == 14.0) {
    // Bevel siding, or the much closer slats in a shutter.
    float h = kind == 10.0 ? 0.166 : 0.069;
    float v = fract(p.y / h);
    float detail = 1.0 - smoothstep(0.18, 0.61, px.y/h);
    float lip = 1.0 - smoothstep(0.01, 0.15, v);
    fCol *= 0.92 + detail * (0.14 - 0.16*v - 0.4*lip);
    fNxy.y += (0.10 - lip * 0.49) * detail;
  } else if (kind == 11.0 || kind == 12.0 || kind == 13.0) {
    // Staggered asphalt shingles, barrel tiles, and pale marble courses.
    bool clay = kind == 12.0, rock = kind == 13.0;
    vec2 pitch = rock ? vec2(0.88,0.38) : clay ? vec2(0.225,0.34) : vec2(0.36,0.165);
    vec2 uv = p / pitch, footprint = px / pitch;
    float keep = 1.0 - smoothstep(0.26,0.8,max(footprint.x,footprint.y));
    if (!clay) uv.x += 0.5*mod(floor(uv.y),2.0);
    vec2 q = fract(uv);
    float tone = fHash(floor(uv)+vec2(18.0,2.0)) - 0.5;
    vec2 edge = min(q,1.0-q)*pitch;
    vec2 joint = 1.0 - smoothstep(vec2(0.0),vec2(rock ? 0.008 : 0.014)+0.33*px,edge);
    float strip = smoothstep(0.0,0.18,q.y);
    float k = 1.0 + tone * (clay ? 0.29 : 0.16) - max(joint.x,joint.y)*(rock ? 0.20 : 0.41);
    if (clay) {
      float arch = 6.2831853 * q.x;
      k *= (0.89 + 0.19*cos(arch)) * (0.72 + 0.28*strip);
      fNxy.x += keep * sin(arch) * 0.42;
    } else if (!rock) {
      k *= (0.89 + 0.11*strip);
    }
    fNxy.y += 0.19*keep*joint.y*sign(0.5-q.y);
    fCol *= mix(rock ? 0.965 : clay ? 0.82 : 0.93,k,keep);
  } else if (kind == 15.0) {
    // Recessed door panels. p is normalised over the entire leaf.
    vec2 a = abs(fract(p*vec2(2.0,3.0))-0.5);
    float d = min((0.355-a.x)*0.49,(0.365-a.y)*0.72);
    float k = 1.0-smoothstep(0.016,0.046,max(px.x,px.y*2.1));
    fCol *= 1.0-k*(0.55*(1.0-smoothstep(0.0,0.016,abs(d)))+0.10*step(0.0,d));
    fNxy.y += k*0.25*(1.0-smoothstep(0.0,0.033,abs(d)))*sign(d);
  } else if (kind == 16.0) {
    fEmis = vec3(1.0,0.65,0.31)*2.1*uNight;
  } else if (kind == 17.0) {
    // Sparse leaf highlights fixed to the hedge, filtered in the distance.
    vec2 leaf = vFuv*19.0;
    float visible = 1.0 - smoothstep(0.21,1.62,max(fwidth(leaf.x),fwidth(leaf.y)));
    float fleck = fVn(leaf);
    float mass = fVn(leaf*.34+2.56);
    fCol *= 0.92 + visible*(fleck*fleck*1.87-0.56+(mass-.5)*.85);
    fNxy += visible*(vec2(fleck,mass)-.5)*.89;
    fRough = 0.88;
  } else if (kind == 18.0) {
    vec2 q = p-.5;
    float f = smoothstep(0.017,.16,max(px.x,px.y));
    float petals = .315+.09*cos(5.0*atan(q.y,q.x+.00001));
    float flower = 1.0-smoothstep(petals-.064,petals+.094,length(q));
    fCol = mix(vec3(.06,.154,.026),fCol,mix(flower,.6,f));
    fCol += vec3(.18,.12,.05)*(1.0-f)*(1.0-smoothstep(.04,.13,length(q)));
  }
}
`;

export function residenceFinishes(mats) {
  // A detail cell with relief on even one building uses the relief material
  // for every other building in that cell, including the residential trim.
  for (const m of [mats?.facade, mats?.relief]) enableFinishes(m);
}

function enableFinishes(m) {
  if (!m || m.userData.atlantaFinishes) return;
  m.userData.atlantaFinishes = true;
  const prev = m.onBeforeCompile,
    key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = function (s, renderer) {
    prev.call(this, s, renderer);
    const point = 'float fDay = 1.0 - uNight;';
    if (!s.fragmentShader.includes(point)) throw new Error('Atlanta facade material has no daylight input');
    s.fragmentShader = s.fragmentShader.replace(point, surfaces + point);
  };
  m.customProgramCacheKey = () => key() + '-atlanta-masonry-1';
  m.needsUpdate = true;
}
