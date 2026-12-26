// The road surface: one MeshStandardMaterial patched with onBeforeCompile, drawn per fragment from the ribbon's vertex
// attributes (RoadNetwork.js RoadBuf: aRoad, aRoad2, aRoad3, aInt). Layers, bottom to top:
//   asphalt     a photo set where the city has one (the procedural canvas otherwise), large-scale tone from the canvas's
//               blurred mips, resurfaced sections (tone and roughness differ) and per-lane paving strips
//   wear        polished tyre tracks (darker, smoother), an oil strip before stop lines, utility-cut and trench patches
//               (fresh ones smoother and darker, old ones grey and rougher) with sealed seams (no relief: a step
//               edge seen at a grazing angle drew a black bar)
//   driver's-seat wear (`wear`, detail tier: the define ROAD_WEAR; off, it compiles to nothing; on in Atlanta and
//               Chicago, off in New York and Miami, where it cost 0.07-0.14 ms a view): wheel paths that vary along
//               the lane, a paler crown between them, a dark oil-drip stripe down the lane centre (freeways, and
//               before a stop line), tyre rubber in the last 30 m before a junction, a tar-sealed paving seam beside
//               a street's lane line in stretches, all milder on streets; the edge band and worn paint below; on
//               concrete, the slab terms below; without a photo set, the procedural canvas's repair rectangles
//               (tiled every 8 m: hard boxes in every lane) flattened
//   detail      (detail tier) sealed transverse cracks and longitudinal paving joints (tar: black, glossy, a hair
//               raised), rumble strips on freeway shoulders, raised reflective markers on freeway lane lines, finger
//               joints across bridge decks; relief as a derivative bump that fades out by the metre-per-pixel, so
//               it never shimmers far away
//   edges       a concrete gutter pan along kerbed streets, lighter older shoulders on freeways, a ragged verge where a
//               freeway meets the ground; (wear) grit and a dark contact band along shoulders, barriers and walls and
//               past a street's gutter pan, and roughness in 10 m patches so the low sun's streak breaks up
//   plazas      (mode 5, MapWorld: the map's plazas under the roads) square pavers 0.75 m, each its own tone
//   paint       lane / edge / centre lines, stop lines, crosswalks, gore chevrons, bike lanes (lines, a hatched buffer,
//               green, a bicycle), car-park stall lines (mode 4), worn where tyres run, a hair raised;
//               (wear) each 12 m of line worn by its own amount (a freeway's a third of a street's); a freeway's lane
//               lines are 15 cm wide (a street's 10) and on concrete lie on a black band that runs on for a dash's
//               length behind each dash
// Everything thin is box-filtered by its pixel footprint (rThin) or fades to its mean tone with distance.
// Freeway concrete (`freeway: 'concrete'`): pale slabs with sawn joints every 4.5 m instead of asphalt on motorways,
// their shoulders asphalt, their ramps (the ribbon's flag 2048: a `*_link` road) asphalt from edge to edge in one tone;
// (wear) slab-to-slab tone (within 15 % of the mean), a replaced slab now and then (paler, unworn), tar over some slabs' joints,
// fine tining. With `relief` (RoadRelief.js RELIEF_SLABS, docs/WORLD_STANDARD.md 10.1) the joints are grooves with
// stained concrete beside them, slabs are cracked, broken at a corner or patched, a lane's stain is the oil band and
// not its wheel paths, a deck is one pour (its shoulders too), the raised markers are drawn at every distance.
// Names other patches read (samples/nyc-night/streetsurface.js, wet.js, samples/miami-drive/world.js): rPaint,
// rPaintCol, rTrack, white, yellow, hw, pw, ch, ac, ad, s, lx, lw, nL, lanes, box, hasI, dI, rA and the line
// `diffuseColor.rgb = mix(diffuseColor.rgb, rPaintCol, rPaint);`.
import * as THREE from 'three';
import { BIKE, GROUND } from './standard.js';
import { RELIEF_PARS, RELIEF_PATCH, RELIEF_MAIN, RELIEF_GUTTER, RELIEF_SURFACE, RELIEF_SLABS, RELIEF_NORMAL } from './RoadRelief.js';
import { markUniforms, MARK_VARYINGS, MARK_VERTEX, MARK_FUNCS, MARK_DECODE, MARK_SURFACE, MARK_LANES, MARK_CROSSING, MARK_AFTER } from './RoadMarkings.js';

const F = (v) => v.toFixed(3); // a figure into GLSL

/**
 * asphalt: procedural canvas texture (8 m tile); pbr (optional): {map, normalMap, roughnessMap, size} photo set tiled at
 * its real-world size, with the procedural texture kept as a large-scale tone layer.
 * @param {THREE.Texture} asphalt
 * @param {{ map: THREE.Texture, normalMap?: THREE.Texture, roughnessMap?: THREE.Texture, size?: number } | null} [pbr]
 * @param {{ detail?: boolean, freeway?: 'asphalt' | 'concrete', wear?: boolean, relief?: { uniforms: object } | null, interstate?: boolean }} [o]  detail: cracks, joints,
 *   rumble strips, markers, deck joints and relief (off for the phone tier); freeway: the motorway surface; wear
 *   (detail tier only; the define ROAD_WEAR; MapWorld passes its `roads.wear`): the
 *   driver's-seat wear on freeways and streets (off, it compiles to nothing); relief (RoadRelief.js createRoadRelief's;
 *   the defines ROAD_RELIEF and, with detail, ROAD_RELIEF_FULL): the surface as a shape (off, it compiles to nothing);
 *   interstate (the define ROAD_INTERSTATE; MapWorld passes `roadside.interstate`): a cutting's shoulder strips (mode -2)
 *   and its apron in the carriageway's own frame (mode -1, FreewayBeds.js), the freeway's concrete without the large tone
 */
export function createRoadMaterial(asphalt, pbr = null, { detail = true, freeway = 'asphalt', wear = false, relief = null, interstate = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ map: pbr ? pbr.map : asphalt, roughness: 0.92, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const macro = { uMacro: { value: asphalt }, uMacroK: { value: 1 } }, marks = markUniforms();
  m.userData.markBoxes = marks.set; // RoadNetwork.meshes: the junctions hatched (RoadMarkings.js)
  if (pbr) {
    const r = 8 / (pbr.size || 3); // ribbon uv = metres / 8
    for (const t of [pbr.map, pbr.normalMap, pbr.roughnessMap]) if (t) t.repeat.set(r, r);
    if (pbr.normalMap) { m.normalMap = pbr.normalMap; m.normalScale.set(0.7, 0.7); }
    if (pbr.roughnessMap) { m.roughnessMap = pbr.roughnessMap; m.roughness = 1; }
    macro.uMacroK.value = 1 / r;
  }
  m.defines = { ...(detail ? { ROAD_DETAIL: '' } : {}), ...(freeway === 'concrete' ? { ROAD_CONCRETE: '' } : {}), ...(detail && wear ? { ROAD_WEAR: '' } : {}), ...(relief ? { ROAD_RELIEF: '' } : {}), ...(interstate ? { ROAD_INTERSTATE: '' } : {}), ...(relief && detail ? { ROAD_RELIEF_FULL: '' } : {}) };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, macro, marks.U, relief && relief.uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 aRoad; attribute vec4 aRoad2; attribute vec4 aInt; attribute vec4 aRoad3; ${MARK_VERTEX[0]}
varying vec4 vRoad; varying vec4 vRoad2; varying vec4 vInt; varying vec4 vRoad3; ${MARK_VARYINGS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vRoad = aRoad; vRoad2 = aRoad2; vInt = aInt; vRoad3 = aRoad3; ${MARK_VERTEX[1]}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec4 vRoad; varying vec4 vRoad2; varying vec4 vInt; varying vec4 vRoad3; ${MARK_VARYINGS}
float rLine(float d, float w, float aa) { return 1.0 - smoothstep(w - aa, w + aa, abs(d)); }
float rBand(float x, float a, float b, float aa) { return smoothstep(a - aa, a + aa, x) * (1.0 - smoothstep(b - aa, b + aa, x)); }
float rHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float rN1(float x, float k) { float i = floor(x), f = fract(x); return mix(rHash(vec2(i, k)), rHash(vec2(i + 1.0, k)), f * f * (3.0 - 2.0 * f)); }
// a line of half-width w at distance d, box-filtered over the pixel's footprint h (half of fwidth(d)): its coverage,
// so a line thinner than a pixel fades to its share instead of shimmering
float rThin(float d, float w, float h) { h = max(h, 1e-4); return clamp((min(w, d + h) - max(-w, d - h)) / (2.0 * h), 0.0, 1.0); }
float rSeg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
// a bicycle and its rider in side view, the bike-lane pictogram (no lettering), its top toward +y: its coverage at p
// (units about a metre), filtered over aa
float rBike(vec2 p, float aa) {
  vec2 rw = vec2(0.48, -0.5), fw = vec2(-0.48, -0.5), ck = vec2(0.0, -0.5), st = vec2(0.18, -0.02), hb = vec2(-0.32, 0.08), sh = vec2(-0.06, 0.48);
  float d = min(abs(length(p - rw) - 0.3), abs(length(p - fw) - 0.3));
  d = min(d, min(rSeg(p, rw, ck), rSeg(p, ck, st)));
  d = min(d, min(rSeg(p, st, rw), rSeg(p, fw, hb)));
  d = min(d, min(rSeg(p, st, hb), min(rSeg(p, st, sh), rSeg(p, sh, hb))));
  d = min(d - 0.05, length(p - vec2(-0.14, 0.72)) - 0.14);
  return 1.0 - smoothstep(-aa, aa, d);
}
vec3 rBumpN(vec3 p, vec3 n, vec2 dH, float faceDir) { // three's perturbNormalArb under its own name
  vec3 sx = normalize(dFdx(p)), sy = normalize(dFdy(p));
  vec3 R1 = cross(sy, n), R2 = cross(n, sx);
  float det = dot(sx, R1) * faceDir;
  vec3 b = abs(det) * n - sign(det) * (dH.x * R1 + dH.y * R2);
  float d = dot(b, b); return d > 0.0 ? b * inversesqrt(d) : n; // (edge on, at the horizon: 0 / 0. See Ground.js gBump)
}
${MARK_FUNCS}
uniform sampler2D uMacro; uniform float uMacroK;${RELIEF_PARS}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
#ifdef ROAD_INTERSTATE
vec3 rGrain = diffuseColor.rgb; // the photo's grain alone, before the large-scale tone
#endif
${pbr ? `{ // the photo's own cracks, tiled every few metres, lined up into one endless crack down a lane: lift every texel
  // much darker than its neighbourhood (a blurred mip) back toward it, so the photo gives grain and tone only
  diffuseColor.rgb = max(diffuseColor.rgb, diffuse * texture2D(map, vMapUv, 4.5).rgb * 0.8);
}
{ // large-scale tone over the photo asphalt from the procedural canvas's blurred mips (its 1 cm cracks, stretched to
  // these scales, read as cracks a hand wide: the bias keeps only the tone and the patches)
  vec3 mc = texture2D(uMacro, vMapUv * uMacroK * 0.31 + 0.17, 3.0).rgb;
  vec3 mc2 = texture2D(uMacro, vMapUv * uMacroK * 0.083 + 0.61, 4.0).rgb;
  diffuseColor.rgb *= clamp(mc.g / 0.048, 0.6, 1.35) * clamp(mc2.g / 0.048, 0.8, 1.2) * 0.92;
}` : `diffuseColor.rgb *= 2.0; // the procedural asphalt alone (a city without photo sets) is half as light
#ifdef ROAD_WEAR
// its repair rectangles, tiled every 8 m, stood in every lane as hard pale and dark boxes: 70% of the tone at their
// scale (a 32-texel mip against the canvas's mean) is taken out, the grain kept
diffuseColor.rgb *= mix(1.0, texture2D(map, vMapUv, 10.0).g / max(texture2D(map, vMapUv, 5.0).g, 1e-3), 0.7);
#endif`}
float rPaint = 0.0; vec3 rPaintCol = vec3(0.86); float rTrack = 0.0; float rPatchK = 0.0; float rConc = 0.0;
float rH = 0.0, rRough = 1.0, rMetal = 0.0; // relief (mm), roughness factor, metalness of deck joints
{
  float sL = vRoad3.z, sR = vRoad3.w;  // shoulders: paved, outside the lane frame and its edge lines
  float ac = vRoad.x - 0.5 * (sL - sR), s = vRoad.y, hw = vRoad.z, pw = vRoad.w;
  float lanes = vRoad2.x, ow = vRoad2.y, mode = vRoad2.z;
  float eR = vRoad2.w, eL = vRoad3.x;  // carriageway beyond the lane frame (RoadMerges.js): extra / closing lanes
  float fl = floor(vRoad3.y + 0.5);    // flags: 1 white left edge, 2 kerbed street, 4 bridge deck, 8 x a driveway's apron (dm), 2048 a ramp
  float fLink = step(2048.0, fl); fl -= 2048.0 * fLink;
  float fWhite = mod(fl, 2.0), fKerb = step(2.0, mod(fl, 4.0)), fDeck = step(4.0, mod(fl, 8.0)), apW = floor(fl / 8.0) * 0.1;
  float ch = hw - pw - 0.5 * (sL + sR);
  float iL = sL > 0.05 ? 0.075 : 0.3, iR = sR > 0.05 ? 0.075 : 0.3; // edge line inset: on the lane's edge beside a shoulder
#ifdef ROAD_INTERSTATE
  iL = mix(0.3, 0.075, min(sL / 0.3, 1.0)); iR = mix(0.3, 0.075, min(sR / 0.3, 1.0)); // (a shoulder eased away beside a joint: no jog in its line)
#endif
  float aaA = fwidth(ac) * 0.6 + 0.002;
  float aaS = fwidth(s) * 0.6 + 0.002;
  float dP = s - vInt.x, dN = vInt.z - s;
  float dI = dN; float rI = vInt.w; float sideN = 1.0;
  if (dP < dN) { dI = dP; rI = vInt.y; sideN = -1.0; }
  float rA = abs(rI);              // junction half-width (negative: geometric junction, no stop line)
  float hasI = step(0.01, rA);
  float ad = abs(ac);
  float eg = vRoad.x > 0.0 ? hw + eR - vRoad.x : hw + eL + vRoad.x; // metres in from the ribbon's own edge
  // the junction box is shared by several ribbons: keep it plain (identical world-space asphalt)
  float box = mix(1.0, smoothstep(rA - 0.4, rA + 1.0, dI), hasI);
  // lane geometry: lane width + coordinate across the lanes of one direction
  float nL = ow < 0.5 ? max(1.0, floor(lanes * 0.5 + 0.01)) : max(1.0, lanes);
  float lw = ow < 0.5 ? ch / nL : 2.0 * ch / nL;
  float lx = ow < 0.5 ? ad : ac + ch;
  float lane = floor(lx / lw) + (ow < 0.5 ? 40.0 * step(0.0, ac) : 0.0); // a lane's id (two-way: per side)
  float fw = fwidth(s), fwx = fwidth(lx); // metres per pixel along / across the road: detail and relief fade out with it
${MARK_DECODE}  float paintWear = 0.0;
#ifdef ROAD_INTERSTATE
  // (a freeway is laid by a machine, kilometres in one go: a third of the tone's wide patches)
  if (mode > 1.5 && mode < 3.5) diffuseColor.rgb = mix(rGrain * 0.94, diffuseColor.rgb, 0.3);
#endif
  if (hw > 0.5 && mode < 2.5) {
    float mk = texture2D(uMacro, vec2(s * 0.011, ac * 0.04 + hw * 0.1) + 0.37).g / 0.048;
    // freeway shoulders: beyond the edge lines (metres past the line's centre)
    float shR = 0.0, shL = 0.0, dShR = 0.0, dShL = 0.0;
    if (mode > 1.5 && ow > 0.5) {
      dShR = lx - (2.0 * ch + eR - iR); dShL = (iL - eL) - lx;
      shR = smoothstep(0.1, 0.2, dShR) * step(0.05, sR); shL = smoothstep(0.1, 0.2, dShL) * step(0.05, sL);
    }
    float conc = 0.0, rRep = 0.0; // concrete; a replaced slab (fresh: no wear yet)
#ifdef ROAD_CONCRETE
    // (the shoulders stay asphalt, and a ramp is asphalt from edge to edge: one road, not a pale lane between dark strips)
    float shc = max(shR, shL);
#ifdef ROAD_RELIEF
    shc *= 1.0 - fDeck; // (a deck is one pour from barrier to barrier)
#endif
#ifdef ROAD_INTERSTATE
    shc = 0.0; // (Atlanta's shoulders are concrete like the lanes, paler: no tyre has worn them)
#endif
    conc = step(1.5, mode) * box * (1.0 - shc);
#ifdef ROAD_RELIEF
    conc *= 1.0 - fLink;
#endif
    if (conc > 0.0) { // ---- concrete freeway: pale slabs 4.5 m long, one lane wide, sawn and sealed joints
      vec2 slab = vec2(floor(s / 4.5), floor(lx / lw));
      float seed = hw;
#ifdef ROAD_RELIEF
      slab.x *= 1.0 - fDeck; seed *= 1.0 - fDeck; // (a deck is one pour: no slab's tone, no step where the road's width changes)
#endif
      float tone = (0.9 + 0.2 * rHash(slab + seed)) * clamp(0.75 + 0.25 * mk, 0.7, 1.2);
#ifdef ROAD_WEAR
      // every slab its own pour, now and then a replaced one: paler, clean (a wider spread of tone, without joints that
      // read from the driver's seat, stood as tiles of another shade: seams, not repairs)
      float hsl = rHash(slab + seed + 0.5);
#ifdef ROAD_RELIEF
      float rep = step(hsl, 0.04) * (1.0 - fDeck);
      tone = mix(tone * (0.95 + 0.1 * rHash(slab * 1.7 + 3.0)), 1.22, rep);
#else
      float rep = step(hsl, 0.07);
      tone = mix(tone * (0.84 + 0.3 * rHash(slab * 1.7 + 3.0)), 1.32, rep);
#endif
#endif
      vec3 cc = vec3(0.26, 0.252, 0.236) * tone * clamp(0.55 + 0.45 * diffuseColor.g / 0.06, 0.7, 1.3);
#ifdef ROAD_INTERSTATE
      cc *= 1.0 + 0.14 * max(shR, shL);
#endif
      diffuseColor.rgb = mix(diffuseColor.rgb, cc, conc);
      float dj = (fract(s / 4.5 + 0.5) - 0.5) * 4.5, dl = (fract(lx / lw + 0.5) - 0.5) * lw;
#if defined(ROAD_WEAR) && defined(ROAD_RELIEF)
      // Broom finish and mineral streaks. Use the road photo at a second
      // aspect ratio for longitudinal grain. A footprint wider than the
      // grooves sees their average instead of alternating bright lines.
      float nearSlab = 1.0 - smoothstep(0.10,0.42,fw);
      vec2 broom = vec2(lx*1.27,s*0.074) + hw*0.23;
      float stria = clamp(texture2D(uMacro,broom).g*19.0 - 0.95,-0.42,0.45);
      float groove = sin(lx*138.8 + 1.1*stria) * (1.0-smoothstep(0.011,0.035,fwx));
      float stone = clamp(texture2D(map,vMapUv*2.3 + vec2(0.27,0.42)).g*15.0,0.32,1.65);
      float aggregate = (stone-0.9)*0.21 + 0.26*stria + groove*0.054;
      diffuseColor.rgb *= 1.0 + conc*nearSlab*aggregate;
      rH += conc*nearSlab*(0.38*groove + 0.69*stria);
      // Repaired joint shoulders are wider than the dark saw cut itself.
      float joint = min(abs(dj),abs(dl));
      float scuff = (1.0-smoothstep(0.045,0.19,joint)) * nearSlab * conc * (1.0-fDeck);
#ifdef ROAD_INTERSTATE
      if (mkHov > 0.5) scuff *= step(0.3, abs(lx - mkHov * lw)); // (between a car pool lane's two lines: the plain slab)
#endif
      diffuseColor.rgb *= 1.0 - scuff * (0.08+0.18*rHash(slab+31.0));
      rRough *= 1.0 + 0.12*scuff - 0.065*stria;
#endif
#ifdef ROAD_RELIEF
${RELIEF_SLABS}#else
      float j = max(rThin(dj, 0.01, fwidth(dj) * 0.5), rThin(dl, 0.01, fwidth(dl) * 0.5));
      float halo = 1.0 - smoothstep(0.0, 0.12, min(abs(dj), abs(dl)));
      diffuseColor.rgb *= 1.0 - conc * (0.55 * j + 0.12 * halo * (1.0 - smoothstep(0.03, 0.08, fw)));
      rH -= conc * 1.2 * j;
#endif
      rRough *= mix(1.0, 0.9, conc);
#ifdef ROAD_WEAR
      // a slab's transverse joint overbanded with tar now and then (black, glossy, 5 cm; slab by slab: across every
      // lane at once it read as the seam between two pieces of road), and transverse tining grooves (19 mm) as relief
      // only, gone once a pixel is over 6 mm
#ifdef ROAD_RELIEF
      float tar = rThin(dj, 0.025, fwidth(dj) * 0.5) * step(0.72, rHash(vec2(floor(s / 4.5 + 0.5), slab.y + 7.0 + hw))) * conc;
      tar *= 1.0 - fDeck; // (no joint there to seal)
#else
      float tar = rThin(dj, 0.025, fwidth(dj) * 0.5) * step(0.4, rHash(vec2(slab.x, 7.0 + hw))) * conc;
#endif
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.02), tar * 0.75);
      rRough *= 1.0 - 0.4 * tar; rH += 0.6 * tar;
      rH += conc * (1.0 - rep) * 0.35 * sin(s * 330.0) * (1.0 - smoothstep(0.003, 0.006, fw));
      rRep = rep * conc;
      rRough *= 1.0 + 0.12 * rRep;
#endif
    }
#ifdef ROAD_RELIEF
    rConc = conc;
#endif
#endif
    // ---- resurfaced sections (a transverse joint where one ends) and per-lane paving strips: tone and texture
    float sec = floor((s + hw * 31.0) / 85.0), hs = rHash(vec2(sec, lanes + 0.37));
    float strip = rHash(vec2(sec, lane + 2.0));
    // (not in a junction box: the ribbons that share it draw the same asphalt there, so their overlap cannot be seen)
    diffuseColor.rgb *= box * (1.0 - conc) * ((0.86 + 0.26 * hs) * (0.95 + 0.1 * strip) - 1.0) + 1.0;
    rRough *= mix(1.0, mix(0.92 + 0.14 * hs, 1.0, conc), box);
    // ---- wear: darker polished tyre tracks in every lane, oil drip strip near stop lines
    float f = (fract(lx / lw) - 0.5) * lw;                // metres from the lane centre
    float inLanes = ow < 0.5 ? step(ad, ch - 0.05) : step(0.05 - eL, lx) * step(lx, 2.0 * ch + eR - 0.05);
    float wp = 1.0 - smoothstep(0.16, 0.46, abs(abs(f) - 0.8));
    float stopZone = hasI * (1.0 - smoothstep(6.0, 30.0, dI)) * smoothstep(rA + 4.0, rA + 7.0, dI);
    float drip = (1.0 - smoothstep(0.1, 0.38, abs(f))) * max(stopZone, step(1.5, mode) * 0.45); // freeways: all along
    rTrack = clamp(wp * clamp(0.45 + 0.4 * mk, 0.3, 1.0) + drip * 0.8, 0.0, 1.0) * inLanes * box;
    paintWear = wp * inLanes;
#ifdef ROAD_RELIEF
    // on concrete the tyres keep their paths clean: what stains a lane is the drip band between them, blotchy along it
    // (the paths themselves a shade darker with rubber, no more)
    if (conc > 0.0) rTrack = mix(rTrack, max(0.22 * rTrack, (1.0 - smoothstep(0.25, 0.8, abs(f))) * (0.3 + 0.55 * rN1(s * 0.13 + lane * 5.3, hw + 27.0)) * inLanes * box), conc);
#endif
#ifdef ROAD_WEAR
    // ---- lane wear read from the driver's seat: tracks that come and go along the lane, a paler crown between them
    // (both milder on streets), a blotchy oil-drip stripe down the middle (freeways, and before a stop line), tyre
    // rubber in the last 25 m before a stop line; across the lane each fades to its mean as a pixel grows (fwx)
    float fast = step(1.5, mode), inW = inLanes * box;
    if (inW > 0.0) { // (lanes only: the branch skips shoulders and junction boxes)
      float farX = smoothstep(0.12, 0.4, fwx);
      float rub = hasI * (1.0 - smoothstep(rA + 12.0, rA + 30.0, dI)) * smoothstep(rA + 4.5, rA + 6.0, dI);
      float lw0 = mix(1.0 - smoothstep(0.16, 0.46, abs(abs(f) - 0.8)), 0.33, farX);
      float wv = (0.6 + 0.8 * rN1(s * 0.023 + lane * 3.1, hw)) * mix(0.8, 1.25, fast);
      float crown = mix(1.0 - smoothstep(0.25, 0.55, abs(abs(f) - 0.42)), 0.25, farX) * (1.0 - lw0);
      float oil = 0.0, oz = max(stopZone, fast) * (1.0 - 0.7 * rRep);
      if (oz > 0.0) oil = mix(1.0 - smoothstep(0.06, 0.3, abs(f + 0.08 * sin(s * 0.11 + lane))), 0.14, farX) * oz * (0.45 + 0.75 * rN1(s * 0.6, lane + 9.0)) * inW;
      float lwK = mix(0.3, 0.6, fast);
#ifdef ROAD_RELIEF
      lwK *= 1.0 - conc;
#endif
      rTrack = clamp(rTrack + (lw0 * (wv - 0.6) * lwK + rub * lw0 * 0.9) * inW, 0.0, 1.0) * (1.0 - 0.7 * rRep);
      diffuseColor.rgb *= (1.0 + mix(0.05, 0.1, fast) * crown * inW * (1.0 - conc * 0.5)) * (1.0 - 0.38 * oil);
      rRough *= 1.0 - 0.25 * oil;
      if (fast > 0.5) {
        // Broad worn paths drift slightly with each lane. Keep the edge of
        // the concrete rougher than the polished tire paths in low sunlight.
        float drift = 0.09*sin(s*0.081 + lane*3.41) + 0.034*sin(s*0.19);
        float band = abs(abs(f + drift)-0.79);
        float tire = (1.0-smoothstep(0.075,0.41,band)) * inW * (1.0-rRep*0.87);
        float rubber = tire*(0.49 + 0.55*rN1(s*0.053,lane+11.3));
        diffuseColor.rgb *= 1.0 - rubber*mix(0.098,0.185,conc);
        rRough *= 1.0 - 0.13*rubber;
      }
      if (fast < 0.5) { // a tar-sealed paving seam 0.3 m inside a lane's right edge, in stretches
        float tl = rThin(f - 0.5 * lw + 0.3 + 0.04 * sin(s * 0.21), 0.035, fwx * 0.5) * step(0.55, rHash(vec2(floor(s / 30.0), lane + hw))) * inW;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.025), 0.7 * tl);
        rRough *= 1.0 - 0.4 * tl;
      }
    }
#endif
    // ---- utility-cut patches: lane-sized rectangles of newer (dark) or older (grey) asphalt + sealed seams
    vec2 cell = vec2(floor(s / 11.0), floor((ac + hw) / 3.3));
    float h0 = rHash(cell + vec2(hw * 1.7, lanes * 0.37));
    if (h0 < 0.14 && conc < 0.5) {
      float u = s - cell.x * 11.0, v = ac + hw - cell.y * 3.3;
      float l0 = 0.5 + rHash(cell + 1.7) * 3.0, l1 = l0 + 1.8 + rHash(cell + 3.1) * 6.0;
      float w0 = 0.2 + rHash(cell + 5.3) * 0.6, w1 = 3.3 - 0.2 - rHash(cell + 7.9) * 0.8;
      float inP = rBand(u, l0, l1, aaS) * rBand(v, w0, w1, aaA);
      float seam = inP * (1.0 - rBand(u, l0 + 0.06, l1 - 0.06, aaS) * rBand(v, w0 + 0.06, w1 - 0.06, aaA));
      rPatchK = (h0 < 0.085 ? -1.0 : 1.0) * inP * box * step(ad, hw - 0.2);
      diffuseColor.rgb *= 1.0 - 0.45 * seam * box;
      rRough *= 1.0 - 0.35 * seam * box;
${RELIEF_PATCH}    }
    // long trench patch along a lane (water / gas main), now and then
    float cs = floor(s / 60.0), ht = rHash(vec2(cs, floor(lx / lw) + hw * 0.13));
    if (ht < 0.07 && conc < 0.5) {
      float u = s - cs * 60.0, t0 = 4.0 + rHash(vec2(cs, 2.2)) * 20.0, t1 = t0 + 14.0 + rHash(vec2(cs, 3.3)) * 22.0;
      float c0 = (floor(lx / lw) + 0.25 + rHash(vec2(cs, 4.4)) * 0.4) * lw;
      float inT = rBand(u, t0, t1, aaS) * rBand(lx, c0, c0 + 0.9, aaA);
      rPatchK = min(rPatchK, -inT * box);
${RELIEF_MAIN}    }
    diffuseColor.rgb *= 1.0 - (0.25 + 0.12 * conc) * rTrack;
    if (rPatchK < 0.0) diffuseColor.rgb *= 1.0 + 0.22 * rPatchK;                       // fresh, darker asphalt
    else if (rPatchK > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.33)) * 1.2), rPatchK * 0.6); // old grey patch
    rRough *= (1.0 - 0.3 * rTrack) * (rPatchK < 0.0 ? 1.0 + 0.2 * rPatchK : 1.0 + 0.12 * rPatchK);
    // ---- freeway shoulders: older, greyer, rougher asphalt
    float sh = max(shR, shL) * box;
#if defined(ROAD_CONCRETE) && defined(ROAD_RELIEF)
    sh = mix(sh, box, fLink);
    diffuseColor.rgb *= 1.0 + 0.25 * box * fLink; // (a ramp off a concrete freeway: one surface from edge to edge, bleached as its shoulders are)
#endif
#ifdef ROAD_RELIEF
    sh *= 1.0 - conc; // (a deck's shoulder is the deck)
#endif
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.333))) * 1.25, sh);
    rRough *= 1.0 + 0.08 * sh;
    // ---- gutter pan along a kerb: 0.45 m of concrete, joints every 3 m, grime toward the kerb
    float gut = fKerb * (1.0 - step(1.5, mode)) * box * (1.0 - smoothstep(0.45 - aaA, 0.45 + aaA, eg));
    if (gut > 0.0) {
      float dj = (fract(s / 3.0 + 0.5) - 0.5) * 3.0;
      vec3 pan = vec3(0.24, 0.235, 0.22) * clamp(0.7 + 0.3 * mk, 0.6, 1.2) * mix(0.55, 1.0, smoothstep(0.02, 0.3, eg));
      diffuseColor.rgb = mix(diffuseColor.rgb, pan, gut);
      diffuseColor.rgb *= 1.0 - 0.6 * gut * rThin(dj, 0.006, fwidth(dj) * 0.5);
      rRough *= mix(1.0, 1.05, gut);
${RELIEF_GUTTER}    }
    diffuseColor.rgb *= 1.0 - 0.6 * fKerb * box * rThin(eg - 0.45, 0.008, aaA * 0.8) * (1.0 - step(1.5, mode)); // pan / asphalt seam
${RELIEF_SURFACE}#ifdef ROAD_DETAIL
    float near = 1.0 - smoothstep(0.03, 0.1, fw);       // detail drawn where a pixel is under ~6 cm
    if (near > 0.0) {
      // ---- sealed transverse cracks (tar bands 7 cm wide, gently wandering) every 9 m cell or so
      // (each runs only in the band its line can wander in, its filter width from fwidth taken outside the branch)
      float tc = floor(s / 9.0), hc = rHash(vec2(tc, hw * 0.7 + 1.3));
      float ts0 = (tc + 0.2 + 0.6 * rHash(vec2(tc, 5.1))) * 9.0;
      if (hc < 0.5 && conc < 0.5 && abs(s - ts0 - 0.27) < 0.45) {
        // a line wandering across the road (1D noise and a ripple), broken into runs, its width varying
        float n = rN1(ac * 0.7, tc);
        float dt = s - ts0 - 0.5 * n - 0.07 * sin(ac * 4.1 + n * 9.0) - 0.025 * sin(ac * 13.0 + hc * 20.0);
        float runs = smoothstep(0.2, 0.3, fract(n * 3.7 + hc * 5.0));
        float tar = rThin(dt, 0.012 + 0.022 * fract(n * 7.3), fw * 0.5) * runs * box;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.015), tar * 0.5 * near);
        rRough *= 1.0 - 0.45 * tar; rH += 0.5 * tar;
      }
      // ---- longitudinal paving joint 0.2 m beside a lane line, sealed in stretches
      float kk = floor(lx / lw + 0.5), dj = lx - kk * lw - 0.2;
      if (kk >= 1.0 && kk < nL - 0.5 && conc < 0.5 && dj > -0.12 && dj < 0.05) {
        float n = rN1(s * 0.4, kk);
        dj += 0.08 * n + 0.015 * sin(s * 2.3 + n * 6.0);
        float jn = rThin(dj, 0.025, fwx * 0.5) * step(0.45, rHash(vec2(floor(s / 23.0), kk + hw))) * box;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.015), jn * 0.7 * near);
        rRough *= 1.0 - 0.45 * jn; rH += 0.5 * jn;
      }
      // ---- freeway: rumble strips on the shoulders, raised reflective markers in the gaps of the lane lines
      if (mode > 1.5 && ow > 0.5) {
        float band = max(rBand(dShR, 0.3, 0.7, aaA) * shR, rBand(dShL, 0.3, 0.7, aaA) * shL) * box;
        if (band > 0.0) {
          float g = abs(fract(s / 0.3) - 0.5) * 2.0;
          float groove = mix(1.0 - smoothstep(0.35, 0.5, g), 0.4, smoothstep(0.2, 0.6, fw / 0.3));
          diffuseColor.rgb *= 1.0 - 0.35 * groove * band;
          rH -= 1.5 * groove * band;
        }
#ifndef ROAD_RELIEF
        float ms = s - (floor(s / 24.0) * 24.0 + 7.5);
        float dk = lx - kk * lw;
        float onDiv = step(1.0, kk) * step(kk, nL - 1.0);
        float rpm = rThin(ms, 0.05, fwidth(ms) * 0.5) * rThin(dk, 0.05, fwidth(dk) * 0.5) * onDiv * box;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.94, 0.9), rpm);
        rRough *= 1.0 - 0.75 * rpm; rH += 3.0 * rpm;
#endif
      }
#ifndef ROAD_RELIEF
      // ---- bridge deck: a steel finger joint every 32 m (with the relief: placed pieces, RoadPieces.js)
      if (fDeck > 0.5) {
        float dd = (fract(s / 32.0 + 0.5) - 0.5) * 32.0;
        float plate = rBand(dd, -0.16, 0.16, aaS), gap = rThin(dd, 0.012, fwidth(dd) * 0.5);
        float fingers = abs(fract(ac / 0.08) - 0.5) * 2.0;
        float teeth = rBand(abs(dd), 0.0, 0.06, aaS) * (1.0 - smoothstep(0.4, 0.6, fingers)) * (1.0 - smoothstep(0.02, 0.05, fw));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.2, 0.19), plate);
        diffuseColor.rgb *= 1.0 - 0.9 * max(gap, teeth);
        rMetal = max(rMetal, 0.6 * plate); rRough *= mix(1.0, 0.5, plate);
        rH += plate * (0.4 - 2.0 * max(gap, teeth));
      }
#endif
    }
#endif
${MARK_SURFACE}    // ---- a ragged verge where a freeway meets the ground (not on decks; not on streets, where a driveway or side
    // road ribbon lying over the street drew its verge as a dark bar across it)
    if (mode > 1.5 && fDeck < 0.5) {
      float rag = 0.08 + 0.2 * clamp(mk - 0.6, 0.0, 1.0) + 0.06 * sin(s * 1.3 + hw);
      float soil = (1.0 - smoothstep(rag - aaA, rag + aaA, eg)) * box;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.052, 0.04), soil * 0.85);
      diffuseColor.rgb *= 1.0 - 0.3 * box * (1.0 - smoothstep(rag, rag + 0.25, eg));
      rRough *= 1.0 + 0.1 * soil;
    }
#ifdef ROAD_WEAR
    // ---- grit and dirt where no tyre sweeps it: a band along the freeway's edges (shoulder, barrier, wall) and, on
    // streets, past the gutter pan, darkest in a soft contact band at the edge itself
    float gb = fast > 0.5 ? 1.6 : (fKerb > 0.5 ? 1.0 : 0.7), g0 = fKerb > 0.5 && fast < 0.5 ? 0.45 : 0.0;
    if (eg < g0 + gb && box > 0.0) { // (near an edge only)
      float grit = (1.0 - smoothstep(g0, g0 + gb, eg)) * box * (0.6 + 0.6 * rN1(s * 0.21, hw + 4.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.108, 0.088) * clamp(0.8 + 0.3 * mk, 0.7, 1.2), 0.5 * grit * (1.0 - gut)); // road dust: paler than asphalt, darker than concrete
      diffuseColor.rgb *= 1.0 - 0.4 * box * (1.0 - smoothstep(0.0, 0.35, eg));
      rRough *= 1.0 + 0.1 * grit;
    }
    // ---- roughness in patches about 10 m long, 2.5 m strips across: the low sun's streak on the road breaks up instead
    // of lying as one even band (no fine term)
    rRough *= mix(1.0, 0.8 + 0.4 * rN1(s * 0.09 + floor(lx / 2.5) * 7.0, hw + 2.0), box);
#endif
    // ---- a driveway's apron across the street's sidewalk (RoadNetwork: the flags' eights): concrete from the kerb line
    // (the drop kerb's seam) to the back of the walk, a scored joint across its middle
    if (apW > 0.0 && hasI > 0.5) {
      float ap = rBand(dI, rA, rA + apW, aaS) * step(ad, hw + 0.05);
      if (ap > 0.0) {
        float dj = min(min(abs(dI - rA), abs(dI - rA - 0.5 * apW)), abs(dI - rA - apW));
        vec3 cc = vec3(0.34, 0.33, 0.31) * (0.88 + 0.24 * rHash(vec2(floor(s), hw))) * clamp(0.75 + 0.25 * mk, 0.7, 1.2);
        cc *= 1.0 - 0.5 * rThin(dj, 0.006, aaS) - 0.25 * (1.0 - smoothstep(0.0, 0.5, dI - rA)); // seams; tyre grime at the lip
        diffuseColor.rgb = mix(diffuseColor.rgb, cc, ap);
        rRough = mix(rRough, 0.9, ap); rTrack *= 1.0 - ap; rPatchK *= 1.0 - ap;
        rH -= ap * rThin(dj, 0.006, aaS);
      }
    }
  }
  // ---- a car park (mode 4, MapWorld ground.lots; Ground.js layoutLot): older greyer asphalt, a tone per lot (ow), oil
  // under every bay, polished aisles, bay lines; ac across the rows (0..hw: modules of bay, aisle, bay; hw < 0: none),
  // s along them (0..pw)
  float lotLine = 0.0;
  if (mode > 3.5 && mode < 4.5) {
    float lt = ow;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.333))) * (1.05 + 0.25 * lt), 0.35 + 0.3 * lt);
    float M = ${(2 * GROUND.stall.d + GROUND.stall.aisle).toFixed(2)}, D = ${GROUND.stall.d.toFixed(2)}, Wb = ${GROUND.stall.w.toFixed(2)};
    float m = floor(ac / M), x = ac - m * M, nMod = floor(hw / M + 0.01);
    float rows = step(0.0, ac) * step(ac, hw + 0.01) * step(-0.05, s) * step(s, pw + 0.05);
    float rowA = step(x, D), rowB = step(M - D, x) * step(m + 0.5, nMod), inBay = (rowA + rowB) * rows;
    float hd = rowA > 0.5 ? x : M - x;                                // metres in from the bay's head
    float bx = (fract(s / Wb) - 0.5) * Wb, bay = floor(s / Wb);
    float oil = inBay * (1.0 - smoothstep(0.15, 0.75, length(vec2(bx * 1.3, (hd - 2.3) * 0.55)))) * step(0.35, rHash(vec2(bay, m * 2.0 + rowA)));
    diffuseColor.rgb *= 1.0 - 0.5 * oil * (0.6 + 0.4 * rN1(s * 3.0, ac));
    float aisle = rows * (1.0 - rowA) * (1.0 - rowB) * (1.0 - smoothstep(0.6, 1.8, abs(x - M * 0.5)));
    diffuseColor.rgb *= 1.0 - 0.12 * aisle;
    rRough *= (1.0 - 0.2 * aisle) * (1.0 - 0.3 * oil);
    float dl = (fract(s / Wb + 0.5) - 0.5) * Wb;
    lotLine = rThin(dl, ${(GROUND.stall.line / 2).toFixed(3)}, fwidth(dl) * 0.5) * inBay * step(0.12, hd);
  }
  // ---- a plaza (mode 5, MapWorld: the map's plazas, cut away under the roads): square pavers 0.75 m in the plaza's
  // frame (s along its longest side, ac across), each a little lighter or darker than the next, sanded joints
  if (mode > 4.5) {
    vec2 q = vec2(s, ac) / 0.75, f = fract(q);
    float e = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)) * 0.75, jt = rThin(e, 0.004, fwidth(e) * 0.5);
    float mk = texture2D(uMacro, vec2(s, ac) * 0.013 + 0.41).g / 0.048;
    diffuseColor.rgb = vec3(0.29, 0.275, 0.245) * (0.9 + 0.14 * rHash(floor(q) + 0.5)) * clamp(0.8 + 0.2 * mk, 0.7, 1.2) * (1.0 - 0.5 * jt)
      * clamp(0.55 + 0.45 * diffuseColor.g / 0.06, 0.7, 1.3); // the photo's grain
    rRough = 0.85; rH -= jt;
  }
  float white = lotLine, yellow = 0.0, green = 0.0;
  if (mode > 2.5 && mode < 3.5) {
    // Stop the diagonal bars at the inside of the paint. The dusty strip
    // at the edge stays outside both stripes, even at the tip of a split.
    float d = (fract((s + abs(ac)) / 7.5 + 0.5) - 0.5) * 7.5;
    float inset = min(0.40, 0.58 * hw);
    float border = hw - ad - inset;
    float bar = rThin(d,0.31,aaS+aaA)*smoothstep(-aaA,aaA,border);
    float rim = rThin(border,0.105,aaA);
    white = max(bar,rim);
    float dirt = 0.09 + 0.08*rN1(s*0.27,33.0);
    diffuseColor.rgb *= 1.0-dirt;
    rRough *= 1.0+0.085*(1.0-white);
  } else if (mode > 0.5 && mode < 2.5) {
    float cw0 = mkL.x, cw1 = mkL.y, st0 = mkL.z, st1 = st0 + 0.45;    // the crossing's layout (RoadMarkings.js)
    // lane lines end at the stop bar or yield line, else just past the crosswalk (motorways: just short of the junction)
    float keep = hasI > 0.5 ? (mode < 1.5 ? smoothstep(mkL.w - 0.35, mkL.w, dI) : smoothstep(rA + 0.6, rA + 1.2, dI)) : 1.0;
    // 3 m dashes, 9 m gaps (US urban), counted from the junction the lanes leave (a whole dash after its crosswalk),
    // solid for the last 15 m before a stop bar or yield line
    float d0 = ow > 0.5 || ac > 0.0 ? s - vInt.x - abs(vInt.y) : vInt.z - s - abs(vInt.w);
    float dash = max(rBand(fract(((d0 < 5e4 ? d0 : s) - 5.0) / 12.0), 0.0, 0.25, aaS / 12.0), mkIn * step(0.5, mkCtl) * step(dI, mkL.w + 15.0));
    float kk = floor(lx / lw + 0.5);                                // nearest lane divider
    // (a freeway's lane lines are 15 cm wide, a street's 10; on concrete, white on pale grey, they are painted on a
    // black band 4 cm wider on each side that runs on for a dash's length after each dash, a contrast marking:
    // without it six lanes read as one slab from the driver's seat)
    float dvW = 0.05, rim = 0.0;
#if defined(ROAD_CONCRETE) && defined(ROAD_RELIEF)
    if (mode > 1.5) dvW = 0.075;
#endif
    float divider = (kk >= 1.0 && kk < nL - 0.5) ? rLine(lx - kk * lw, dvW, aaA) * dash : 0.0;
    // a lane line needs a (nearly) whole lane on both sides: lanes that open or close over a taper lose theirs
    float whole = ow > 0.5 ? step(0.9 * lw, min(2.0 * ch + eR - kk * lw, kk * lw + eL)) : 1.0;
    divider *= whole;
    if (rConc > 0.0 && kk >= 1.0 && kk < nL - 0.5) rim = rLine(lx - kk * lw, dvW + 0.04, aaA) * max(dash, rBand(fract(((d0 < 5e4 ? d0 : s) - 5.0) / 12.0), 0.25, 0.5, aaS / 12.0)) * whole;
#ifdef ROAD_INTERSTATE
    if (mkHov > 0.5 && mode > 1.5) { // car pool lanes: two solid 13 cm lines 16 cm apart in place of the dashes on their right, a diamond in each lane
      if (kk == mkHov) { divider = rThin(abs(lx - kk * lw) - 0.145, 0.065, aaA * 0.8) * whole; rim = 0.0; }
      float hk = floor(lx / lw);
      if (hk >= 0.0 && hk < mkHov) { // (3.8 m by 1 m, an outline 15 cm wide)
        vec2 q = abs(vec2(lx - (hk + 0.5) * lw, (fract(s / 150.0) - 0.5) * 150.0));
        divider = max(divider, rThin((1.0 - q.x / 0.5 - q.y / 1.9) * 0.4835 - 0.075, 0.075, 0.7 * (aaA + 0.26 * aaS)));
      }
    }
#endif
${MARK_LANES}    if (ow < 0.5) {
      // two-way: double yellow centre line (two 10 cm lines, 10 cm apart)
      if (lanes >= 2.0) yellow = rLine(ad - 0.1, 0.05, aaA);
      white = divider;
    } else {
      white = divider;
      if (mode > 1.5) {
        // freeway edges follow the carriageway's edge (yellow left, white right; a gore side is white); beside an
        // extra lane the frame's edge becomes a wide dotted lane line (0.9 m dots, 2.7 m gaps)
        yellow = rLine(lx - iL + eL, 0.075, aaA);
        float dots = rThin((fract(s / 3.6 + 0.5) - 0.5)*3.6, 0.45, aaS);
        // Carry the dotted guide as far as the usable part of the taper.
        float opening = max(eR,eL);
        if (opening > 0.32 * lw) {
          float l = eR > eL ? lx - 2.0*ch + iR : lx - iL;
          float alpha = smoothstep(0.32*lw,0.72*lw,opening);
          float paint = rLine(l,0.115,aaA)*dots*alpha;
          white = max(white,paint);
          rim = max(rim,rLine(l,0.163,aaA)*dots*alpha);
          float mark = rThin((fract(s/7.2) - 0.5)*7.2,0.09,aaS)*rThin(l,0.088,aaA)*alpha;
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(0.97,0.93,0.82),mark);
          rH += 2.7*mark;
          rRough *= 1.0-0.6*mark;
        }
        if (fWhite > 0.5) { white = max(white, yellow); yellow = 0.0; }
      }
    }
    if (pw > 0.1) white = max(white, rLine(ad - ch, 0.05, aaA));     // parking-lane lines
    else if (mode > 1.5) {
      float dE = ow < 0.5 ? ad - (ch - iR) : lx - 2.0 * ch - eR + iR;
      white = max(white, rLine(dE, 0.075, aaA));
      if (rConc > 0.0) rim = max(rim, rLine(dE, 0.115, aaA));
    }
    if (rim > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.022), 0.85 * rim * rConc);
    // bike lanes (a street's shoulder ${F(BIKE.min)} m or wider: RoadNetwork roadStyle, map cycleway): a line at the lanes'
    // edge, before a track a buffer of diagonal hatching, the far line where a parking lane lies beyond, green paint
    // (a track all along, a painted lane before a junction) clear of the gutter pan, a bicycle every 36 m
    float bkW = ac > 0.0 ? sR : sL, bkD = ad - ch;
    if (mode < 1.5 && bkW > ${F(BIKE.min)} && bkD > -0.2 && bkD < bkW + 0.2) {
      float buf = bkW > ${F(BIKE.buffer + BIKE.min)} ? ${F(BIKE.buffer)} : 0.0, db = bkD - buf, gw = bkW - buf - (pw > 0.1 ? 0.0 : 0.45);
      white = max(white, rLine(bkD, 0.05, aaA));
      if (buf > 0.0) white = max(white, max(rLine(db, 0.05, aaA), rBand(bkD, 0.0, buf, aaA) * rThin(fract((s + bkD) / 3.0 + 0.5) - 0.5, 0.03, (aaS + aaA) / 6.0)));
      if (pw > 0.1) white = max(white, rLine(bkD - bkW, 0.05, aaA));
      float crossing = hasI * (1.0 - smoothstep(rA + 15.0, rA + 25.0, dI));
      green = rBand(db, 0.08, gw - 0.08, aaA) * (buf > 0.0 ? 1.0 : mix(0.30,1.0,crossing));
      float sc = clamp(gw / 1.7, 0.6, 1.1);
      vec2 q = vec2(db - 0.5 * gw, (fract(s / 36.0) - 0.5) * 36.0 * (ow > 0.5 || ac > 0.0 ? 1.0 : -1.0)) / sc;
      float symbol = (aaA + aaS)*0.62/sc;
      if (abs(q.y) < 1.1) white = max(white,rBike(q,symbol));
      // Direction arrow paired with each bicycle. Fade before a subpixel
      // shaft starts to shimmer, independently of the continuous lane edge.
      if (q.y > 1.15 && q.y < 3.45) {
        float stem = rSeg(q,vec2(0,1.45),vec2(0,3.04));
        float wing = rSeg(vec2(abs(q.x),q.y),vec2(0,3.04),vec2(0.44,2.39));
        float arrow = 1.0-smoothstep(0.091-symbol,0.091+symbol,min(stem,wing));
        white = max(white,arrow*(1.0-smoothstep(0.1,0.38,symbol)));
      }
    }
    white *= keep; yellow *= keep; green *= keep;
    if (mode < 1.5 && hasI > 0.5) {
      // the crosswalk in the street's style, the stop bar or yield line and the turn arrows (RoadMarkings.js)
${MARK_CROSSING}      paintWear *= 1.0 - rBand(dI, cw0 - 0.5, st1 + 0.5, aaS) * 0.3;   // crosswalks / stop lines: worn where the tyres run
    }
  }
#ifdef ROAD_INTERSTATE
  if (mode < -1.5) { // ---- a shoulder strip (FreewayBeds.js): ac m out from the paved edge, pw wide, the carriageway's own shoulder lanes m
    float g = rGrain.g / 0.06, x = vRoad.x, far = smoothstep(0.05, 0.3, max(fw, aaA));
    float tone = 0.94 + 0.12 * rN1(s * 0.021, lanes + 3.0), cs = step(0.5, ow); // (ow: concrete beside a main carriageway, asphalt beside a ramp)
    diffuseColor.rgb = mix(vec3(0.104, 0.101, 0.095) * clamp(0.45 + 0.55 * g, 0.55, 1.5), vec3(0.262, 0.253, 0.235) * clamp(0.6 + 0.4 * g, 0.7, 1.35), cs) * tone;
    float ds = (fract(s / 4.5 + 0.5) - 0.5) * 4.5;
    diffuseColor.rgb *= 1.0 - 0.55 * cs * rThin(ds, 0.01, fw * 0.5);
    // the seam where the two pours meet, sealed; one more down the strip's middle in stretches
    float seam = rThin(x - 0.03, 0.022, aaA * 0.8) + 0.6 * rThin(x - 1.62 - 0.03 * sin(s * 0.7), 0.014, aaA * 0.8) * step(0.45, rHash(vec2(floor(s / 37.0), 5.0)));
    // sealed cracks across it, no two alike
    float tc = floor(s / 13.0), tn = rN1(x * 1.3, tc), tar = rThin(s - (tc + 0.2 + 0.6 * rHash(vec2(tc, 8.1))) * 13.0 - 0.35 * tn - 0.04 * sin(x * 7.0 + tn * 9.0), 0.016, fw * 0.5) * step(rHash(vec2(tc, 2.7)), 0.6) * (1.0 - cs);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.02), 0.75 * min(seam + tar, 1.0));
    rRough = 1.05 - 0.35 * min(seam + tar, 1.0); rH += 0.5 * (seam + tar);
    if (lanes < 0.4) { // rumble strip: milled grooves, a hand's width beyond the edge line
      float band = rBand(x, 0.3, 0.7, aaA), gv = abs(fract(s / 0.3) - 0.5) * 2.0, groove = mix(1.0 - smoothstep(0.35, 0.5, gv), 0.4, smoothstep(0.2, 0.6, fw / 0.3));
      diffuseColor.rgb *= 1.0 - 0.35 * groove * band; rH -= 1.5 * groove * band;
    }
    // what the traffic blows against the barrier: dust and grit in a band at its foot, heavier in stretches
    float dirt = smoothstep(pw - 1.1, pw - 0.15, x) * (0.35 + 0.65 * rN1(s * 0.16, lanes + 9.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.135, 0.12, 0.096) * (0.75 + 0.35 * g), 0.55 * dirt);
    rRough *= 1.0 + 0.08 * dirt;
    rConc = mix(0.35, 1.0, cs); // (kept drier than a street: the rain film reads it)
  } else if (mode < -0.5) { // ---- the apron: poured concrete, sawn 4.5 m by 3.6 m along the nearest carriageway; pw m off the nearest wall
    float g = rGrain.g / 0.06, px = max(fw, aaA);
    vec2 slab = floor(vec2(s / 4.5, vRoad.x / 3.6));
    float ds = (fract(s / 4.5 + 0.5) - 0.5) * 4.5, da = (fract(vRoad.x / 3.6 + 0.5) - 0.5) * 3.6, jt = max(rThin(ds, 0.008, fw * 0.5), rThin(da, 0.008, aaA * 0.8));
    vec3 cc = vec3(0.285, 0.276, 0.258) * (0.95 + 0.1 * rHash(slab + 0.5)) * clamp(0.6 + 0.4 * g, 0.7, 1.35);
    cc *= 1.0 - 0.6 * jt - 0.1 * (1.0 - smoothstep(0.0, 0.14, min(abs(ds), abs(da)))) * (1.0 - smoothstep(0.1, 0.4, px));
    // the drain: a shallow channel cast a metre out from the wall, a slot down its middle
    float ch = rBand(pw, 0.72, 1.18, aaA + 0.01), slot = rThin(pw - 0.95, 0.045, aaA * 0.8);
    cc *= (1.0 - 0.12 * ch) * (1.0 - 0.75 * slot);
    float dirt = (1.0 - smoothstep(0.1, 1.5, pw)) * (0.3 + 0.7 * rN1(s * 0.22, 6.0));
    diffuseColor.rgb = mix(cc, vec3(0.115, 0.104, 0.085), 0.6 * dirt);
    rRough = 0.95; rH -= 1.2 * jt + 2.0 * slot; rConc = 1.0;
  }
#else
  // a cutting's floor (mode -1, Cutting.js): a concrete apron, the freeway concrete's tone, 6 m pours (WORLD_STANDARD 6.1)
  if (mode < -0.5) diffuseColor.rgb = vec3(0.26, 0.252, 0.236) * (0.92 + 0.16 * rHash(floor(vMapUv * 8.0 / 6.0))) * clamp(0.55 + 0.45 * diffuseColor.g / 0.06, 0.7, 1.3);
#endif
  float wear = (0.72 + 0.4 * clamp(diffuseColor.g * 3.0, 0.0, 1.0)) * (1.0 - 0.45 * paintWear);
  if (green > 0.0) {
    float grit = clamp(diffuseColor.g*7.8,0.16,0.82);
    vec3 bike = vec3(0.023,0.278,0.149)*(0.78 + 0.46*grit);
    diffuseColor.rgb = mix(diffuseColor.rgb,bike,green*0.89);
    rRough *= 1.0 - 0.11*green;
  }
#ifdef ROAD_WEAR
  // paint ages unevenly: each 12 m dash (and stretch of a solid line) its own wear, thinner in blotches where tyres
  // cross it (metre scale: no fine term), so a lane line is no longer one clean white stripe
  // (a freeway's lines are kept up: a third of a street's wear)
  float protectPaint = 0.0;
#if defined(ROAD_CONCRETE) && defined(ROAD_RELIEF)
  if (mode > 1.5 && mode < 2.5) protectPaint = 0.67;
#endif
  if (max(white, yellow) > 0.0) wear *= mix((1.0 - 0.35 * rHash(vec2(floor(s / 12.0), floor(vRoad.x * 0.25) + vRoad.z))) * (0.72 + 0.28 * rN1(s * 0.9, floor(vRoad.x * 2.0))), 1.0, protectPaint);
#endif
#ifdef ROAD_RELIEF
  wear *= 1.0 - rPot; // (no paint left in a pothole)
#endif
  rPaint = clamp(max(white, yellow) * wear, 0.0, 1.0);
  rH += 0.5 * rPaint;
  rPaintCol = yellow > white ? vec3(0.86, 0.6, 0.08) : vec3(0.9, 0.9, 0.88);
  diffuseColor.rgb = mix(diffuseColor.rgb, rPaintCol, rPaint);
  ${MARK_AFTER}
}`)
      .replace('#include <roughnessmap_fragment>', `${pbr ? '#include <roughnessmap_fragment>\nroughnessFactor *= rRough;' : 'float roughnessFactor = roughness * rRough;'}
roughnessFactor = mix(roughnessFactor, 0.6, rPaint);
#ifdef ENGINE_GBUFFER
engineGbRoughness = roughnessFactor;
#endif`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = max(metalnessFactor, rMetal);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
#if defined( ROAD_DETAIL ) || defined( ROAD_RELIEF )
{ // relief (rH, mm) as a derivative bump, near only: a pixel over ~4 cm sees the photo normal alone
#ifdef ROAD_RELIEF
${RELIEF_NORMAL}#else
  vec2 dH = vec2(dFdx(rH), dFdy(rH)) * 0.002 * (1.0 - smoothstep(0.015, 0.04, fwidth(vRoad.y)));
#endif
  normal = rBumpN(-vViewPosition, normal, clamp(dH, -0.05, 0.05), faceDirection);
#ifdef ENGINE_GBUFFER
  engineGbN = normal;
#endif
}
#endif`);
  };
  m.customProgramCacheKey = () => `roadster-road${pbr ? '-pbr' : ''}-9${detail ? 'd' : ''}${freeway === 'concrete' ? 'c' : ''}${'ROAD_WEAR' in m.defines ? 'w' : ''}${relief ? 'r' : ''}${interstate ? 'i' : ''}`;
  return m;
}

