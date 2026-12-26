// People: pedestrians from the Blender people kit (samples/public/people/, made by tools/blender/people/; its README is the
// contract): figures put together at run time from parts (a head, hair, hands, clothes, shoes, what they carry), one skeleton,
// its clips baked into one texture, the whole crowd in one multi-draw per pass.
//
//   const kit = await loadPeople(import.meta.env.BASE_URL + 'people/');            // { lite: true }: the phones' file
//   const crowd = new PeopleCrowd(kit, { max: 120 });  scene.add(crowd.mesh);
//   const p = crowd.add({ look: dressPerson(rng, { place: 'cold', hour: 18, parts: kit.parts }), x, y, z, heading: 0, clip: 'walk' });
//   per frame: p.x = ...; p.rate = speed / kit.clips.walk.speed; crowd.play(p, 'wait'); crowd.update(dt);
//
// StreetPeople.js walks them round a MapWorld city.
//
// Kit file: skinned meshes `<part>.<near|mid|low|far>` on 30 bones. Their vertex colour is no colour: r how open the point
// is (shade), g its slot x 8 (SLOTS: which of the person's colours it takes), b how far a fuller build pushes it out along
// its normal (on a face: the blush), a the metres to the nearest seam, 0.5 + d / 0.06 (on a face: to the lips' edge), drawn as a
// crisp line at any distance from a coarse mesh.
//
// Drawing. PeopleCrowd.mesh is a multi-draw mesh (three's batch path with its own shader part): every part of every person
// in view is one sub-draw, the draw id gives the person, a small texture the person's place, clip frames, colours and
// build, and the bone texture the pose (rows: frames, three texels a bone, filtered between two frames; two clips blended
// while one gives way to the next). One draw call per pass that sees people: the view and the shadow cascades near them.
// Shadows come from one level below the drawn one, out to `shadowFar`. With the G-buffer each vertex writes the motion of
// its own limb (last frame's pose), so TAA follows a swinging arm.
//
// Levels: near to `lod[0]` metres (the nearest `nearMax` people only), mid to lod[1], low to lod[2], far beyond, none past
// lod[3]; distances for a 62 degree view, scaled by the camera's zoom.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { movingCaster } from '../render/ShadowCache.js';
import { releaseGeometry } from '../render/Memory.js';

/** The slots of the kit's faces (parts.py SLOTS): the first nine take a person's own colours, the rest are fixed. */
export const SLOTS = ['skin', 'face', 'hair', 'top', 'top2', 'bottom', 'shoe', 'accent', 'iris', 'white', 'dark', 'sole', 'leather', 'metal', 'button', 'hivis', 'reflect', 'sock', 'tights', 'screen'];
const LEVELS = ['near', 'mid', 'low', 'far'];
const ROWS_FPS = 30, STILL_FPS = 12; // the bone texture's frames a second: a walk's, a standing clip's
const TEX = 12; // texels per person
const FADE = 0.5; // s: a person appears or leaves in this time (dithered)

/**
 * @typedef {{ row: number, frames: number, seconds: number, speed: number }} PeopleClip  first row, frames (one more row closes the loop), length, the speed it walks at (m/s, 0: standing)
 * @typedef {{ geometry: THREE.BufferGeometry, bones: THREE.DataTexture, names: string[], clips: Record<string, PeopleClip>, parts: Map<string, ([number, number] | null)[]>, seat: number, lite: boolean, tris: number }} PeopleKit
 *   names: the bones, in the texture's order; parts: per part and level [first index, index count]
 * @typedef {{ parts: string[], skin: THREE.Color, hair: THREE.Color, top: THREE.Color, top2: THREE.Color, bottom: THREE.Color, shoe: THREE.Color, accent: THREE.Color, iris: THREE.Color,
 *   scale: number, build: number, topPattern: number, bottomPattern: number, gait: string, umbrella: boolean, phone: boolean, stroller: boolean, senior: boolean }} PersonLook
 */

/**
 * Fetch the people kit.
 * @param {string} base  folder URL with a trailing slash
 * @param {{ lite?: boolean }} [o]  lite: the phones' file (fewer parts and clips, no near level)
 * @returns {Promise<PeopleKit>}
 */
export async function loadPeople(base, { lite = false } = {}) {
  const url = `${base}${lite ? 'people-lite' : 'people'}.glb`, r = await fetch(url);
  if (!r.ok) throw new Error(`loadPeople: ${url}: ${r.status}`);
  return parsePeople(await r.arrayBuffer(), { lite });
}

/**
 * Parse a people file: every part and level in one geometry, the clips baked into the bone texture.
 * @param {ArrayBuffer} buffer  @param {{ lite?: boolean }} [o]
 * @returns {Promise<PeopleKit>}
 */
export async function parsePeople(buffer, { lite = false } = {}) {
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
  const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buffer, '');
  const meshes = [], bones = [];
  let info = null;
  g.scene.traverse((o) => { if (o.isMesh) meshes.push(o); if (o.userData.clips) info = o.userData; });
  if (!meshes.length || !info) throw new Error('parsePeople: not a people kit');
  const skeleton = meshes[0].skeleton;
  bones.push(...skeleton.bones);
  // ---- the parts, one after another
  let V = 0, I = 0;
  for (const m of meshes) { V += m.geometry.attributes.position.count; I += m.geometry.index.count; }
  const pos = new Float32Array(V * 3), nor = new Int8Array(V * 4), col = new Uint8Array(V * 4), bone = new Uint8Array(V * 4), wt = new Uint8Array(V * 4), index = new Uint32Array(I);
  const parts = new Map();
  let v = 0, i = 0;
  for (const m of meshes) {
    const id = /^(.+?)\.?(near|mid|low|far)$/.exec(m.userData.name || m.name), A = m.geometry.attributes, n = A.position.count, ix = m.geometry.index;
    if (!id) continue;
    // (the file's joints are this mesh's skeleton's: the same list for all, checked)
    const map = m.skeleton.bones.map((b) => bones.indexOf(b));
    for (let k = 0; k < n; k++) {
      const q = v + k;
      pos[q * 3] = A.position.getX(k); pos[q * 3 + 1] = A.position.getY(k); pos[q * 3 + 2] = A.position.getZ(k);
      nor[q * 4] = Math.round(A.normal.getX(k) * 127); nor[q * 4 + 1] = Math.round(A.normal.getY(k) * 127); nor[q * 4 + 2] = Math.round(A.normal.getZ(k) * 127);
      for (let j = 0; j < 4; j++) {
        col[q * 4 + j] = Math.round(A.color.getComponent(k, j) * 255);
        bone[q * 4 + j] = map[A.skinIndex.getComponent(k, j)]; wt[q * 4 + j] = Math.round(A.skinWeight.getComponent(k, j) * 255);
      }
    }
    for (let k = 0; k < ix.count; k++) index[i + k] = ix.getX(k) + v;
    let P = parts.get(id[1]);
    if (!P) parts.set(id[1], P = [null, null, null, null]);
    P[LEVELS.indexOf(id[2])] = [i, ix.count];
    v += n; i += ix.count;
    m.geometry.dispose();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  geometry.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true));
  geometry.setAttribute('aBone', new THREE.BufferAttribute(bone, 4));
  geometry.setAttribute('aWeight', new THREE.BufferAttribute(wt, 4, true));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 3);
  geometry.boundingBox = new THREE.Box3(new THREE.Vector3(-3, -1, -3), new THREE.Vector3(3, 3, 3));
  // ---- the clips
  const times = JSON.parse(info.clips), clips = {}, NB = bones.length;
  let rows = 0;
  for (const a of g.animations) {
    const [seconds, speed] = times[a.name] || [a.duration, 0], frames = Math.max(2, Math.round(seconds * (seconds < 2 ? ROWS_FPS : STILL_FPS)));
    clips[a.name] = { row: rows, frames, seconds, speed };
    rows += frames + 1;
  }
  const data = new Uint16Array(NB * 3 * rows * 4), M = new THREE.Matrix4(), half = THREE.DataUtils.toHalfFloat;
  const root = g.scene, mixer = new THREE.AnimationMixer(root);
  root.updateMatrixWorld(true);
  for (const a of g.animations) {
    const c = clips[a.name], act = mixer.clipAction(a);
    act.play();
    for (let f = 0; f <= c.frames; f++) {
      mixer.setTime(((f % c.frames) / c.frames) * a.duration);
      root.updateMatrixWorld(true);
      for (let b = 0; b < NB; b++) {
        const e = M.multiplyMatrices(bones[b].matrixWorld, skeleton.boneInverses[b]).elements, o = ((c.row + f) * NB + b) * 12;
        for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) data[o + r * 4 + k] = half(e[k * 4 + r]);
      }
    }
    act.stop(); mixer.uncacheClip(a);
  }
  const tex = new THREE.DataTexture(data, NB * 3, rows, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true; tex.name = 'people-bones';
  return { geometry, bones: tex, names: bones.map((b) => b.name), clips, parts, seat: info.seat || 0.46, lite, tris: I / 3 };
}

// ------------------------------------------------------------------ the shader
const VERT_PARS = /* glsl */`
attribute vec4 aCol, aBone, aWeight;
uniform highp sampler2D uBones, uPeople;
flat varying float vSlot; flat varying vec2 vPat; flat varying float vFade;
varying vec4 vMark; varying vec3 vBind; flat varying vec3 vPal2;
varying vec3 vPal;
vec4 peT( int k, int i ) { return texelFetch( uPeople, ivec2( k, i ), 0 ); }
void peSkin( float row, vec3 p, vec3 n, out vec3 q, out vec3 m ) {
	vec2 s = 1.0 / vec2( textureSize( uBones, 0 ) );
	vec4 a = vec4( 0.0 ), b = vec4( 0.0 ), c = vec4( 0.0 );
	float y = ( row + 0.5 ) * s.y;
	for ( int j = 0; j < 4; j ++ ) {
		float w = aWeight[ j ];
		if ( w <= 0.0 ) continue;
		float x = aBone[ j ] * 3.0 + 0.5;
		a += w * textureLod( uBones, vec2( x * s.x, y ), 0.0 ); b += w * textureLod( uBones, vec2( ( x + 1.0 ) * s.x, y ), 0.0 ); c += w * textureLod( uBones, vec2( ( x + 2.0 ) * s.x, y ), 0.0 );
	}
	float k = 1.0 / max( dot( aWeight, vec4( 1.0 ) ), 1e-3 );
	vec4 h = vec4( p, 1.0 );
	q = vec3( dot( a, h ), dot( b, h ), dot( c, h ) ) * k;
	m = vec3( dot( a.xyz, n ), dot( b.xyz, n ), dot( c.xyz, n ) );
}
`;
const FIXED = [[0.52, 0.50, 0.47], [0.012, 0.011, 0.011], [0.028, 0.025, 0.022], [0.07, 0.035, 0.018], [0.45, 0.45, 0.46], [0.42, 0.40, 0.36], [0.50, 0.86, 0.02], [0.62, 0.64, 0.66], [0.50, 0.50, 0.49], [0.018, 0.018, 0.022], [0.25, 0.42, 0.62]];
const VERT_MAIN = /* glsl */`
int peI = int( getIndirectIndex( gl_DrawID ) );
vec4 pe0 = peT( 0, peI ), pe1 = peT( 1, peI );
float peSlot = floor( aCol.g * 255.0 / 8.0 + 0.5 );
vec4 pe3 = peT( 3, peI );
vec3 peB = position + normal * ( peSlot == 1.0 ? 0.0 : aCol.b * pe3.w );
vec3 peP, peN;
peSkin( pe1.x, peB, normal, peP, peN );
if ( pe1.z > 0.0 ) { vec3 q, m; peSkin( pe1.y, peB, normal, q, m ); peP = mix( peP, q, pe1.z ); peN = mix( peN, m, pe1.z ); }
mat4 batchingMatrix = mat4( 1.0 );
{ float c = cos( pe0.w ) * pe1.w, s = sin( pe0.w ) * pe1.w; batchingMatrix = mat4( c, 0.0, - s, 0.0, 0.0, pe1.w, 0.0, 0.0, s, 0.0, c, 0.0, pe0.xyz, 1.0 ); }
`;
const VERT_COLOUR = /* glsl */`
{
	vSlot = peSlot; vMark = aCol; vBind = position;
	vec4 pt = peT( 4, peI ), pb = peT( 6, peI ), p7 = peT( 7, peI );
	vPal2 = p7.rgb; vFade = p7.a;
	int s = int( peSlot );
	vPal = s <= 1 ? pt.rgb : s <= 8 ? peT( s + 3, peI ).rgb : peFixed[ min( s, 19 ) - 9 ];
	vPat = s == 3 ? vec2( pt.a, 1.0 ) : s == 5 ? vec2( peT( 8, peI ).a, 1.0 ) : vec2( 0.0 );
}
`;
const VERT_VELOCITY = /* glsl */`
#ifdef ENGINE_GBUFFER
{
	vec4 pq = peT( 2, peI ); vec3 a, b, q, m;
	peSkin( pe3.x, peB, normal, a, m );
	if ( pe3.z > 0.0 ) { peSkin( pe3.y, peB, normal, q, m ); a = mix( a, q, pe3.z ); }
	a *= pe1.w; b = peP * pe1.w;
	float c = cos( pq.w ), s = sin( pq.w ), c1 = cos( pe0.w ), s1 = sin( pe0.w );
	vec3 d = vec3( c * a.x + s * a.z, a.y, c * a.z - s * a.x ) - vec3( c1 * b.x + s1 * b.z, b.y, c1 * b.z - s1 * b.x ) + ( pq.xyz - pe0.xyz );
	vEngineClipPrev = engineViewToPrevClip * vec4( mvPosition.xyz + mat3( viewMatrix ) * d, 1.0 );
}
#endif
`;
const FRAG_PARS = /* glsl */`
flat varying float vSlot; flat varying vec2 vPat; flat varying float vFade;
varying vec4 vMark; varying vec3 vBind; flat varying vec3 vPal2;
varying vec3 vPal;
float peRough = 0.8, peMetal = 0.0; vec3 peGlow = vec3( 0.0 );
float peHash( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float peNoise( vec3 x ) {
	vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
	return mix( mix( mix( peHash( i ), peHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( peHash( i + vec3( 0, 1, 0 ) ), peHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
		mix( mix( peHash( i + vec3( 0, 0, 1 ) ), peHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( peHash( i + vec3( 0, 1, 1 ) ), peHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}
float peLine( float d, float w ) { float a = fwidth( d ); return ( 1.0 - smoothstep( w, w + a * 1.2 + 1e-5, abs( d ) ) ) * clamp( 1.6 - a * 500.0, 0.0, 1.0 ); }
vec3 pePattern( vec3 c, vec3 c2, float id, vec3 p ) {
	if ( id < 0.5 ) return c;
	float ax = abs( p.z ) > 0.03 ? p.x : p.x, f = clamp( 1.5 - fwidth( p.y ) * 60.0, 0.0, 1.0 ), t = 0.0;
	if ( id < 1.5 ) t = smoothstep( 0.30, 0.36, abs( fract( p.y * 22.0 ) - 0.5 ) );                                 // sailor stripes
	else if ( id < 2.5 ) t = 0.45 * step( 0.5, fract( p.y * 14.0 ) ) + 0.45 * step( 0.5, fract( ax * 14.0 ) );        // checks
	else if ( id < 3.5 ) t = 0.55 * ( 1.0 - smoothstep( 0.03, 0.08, abs( fract( ax * 46.0 ) - 0.5 ) ) );             // pinstripes
	else if ( id < 4.5 ) { vec3 q = p * 26.0; vec2 g = vec2( ax * 26.0 + 0.5 * step( 1.0, mod( floor( p.y * 26.0 ), 2.0 ) ), p.y * 26.0 ); t = 1.0 - smoothstep( 0.22, 0.28, length( fract( g ) - 0.5 ) ); } // dots
	else if ( id < 5.5 ) t = 0.5 * smoothstep( 0.56, 0.62, peNoise( p * 95.0 ) );                                           // a small print
	else t = smoothstep( 1.27, 1.275, p.y ) * ( 1.0 - smoothstep( 1.33, 1.335, p.y ) );                                // a chest band
	return mix( c, c2, t * f );
}
`;
const FRAG_COLOUR = /* glsl */`
if ( vFade < 0.999 && fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) >= vFade ) discard;
float peBump = 0.0;
{
	int s = int( vSlot + 0.5 );
	vec3 c = vPal, p = vBind;
	float d = ( vMark.a - 0.5 ) * 0.06, nearK = clamp( 2.0 - fwidth( p.y ) * 700.0, 0.0, 1.0 );
	if ( s == 1 ) {
		float a = fwidth( d ), lip = 1.0 - smoothstep( - 0.0004 - a, 0.0005 + a, d );
		c *= mix( vec3( 1.0 ), vec3( 1.04, 0.80, 0.76 ), vMark.b * 0.55 );
		c = mix( c, c * vec3( 0.86, 0.56, 0.56 ), lip * 0.85 );
		c *= 0.95 + 0.10 * peNoise( p * 150.0 );
		peRough = mix( 0.52, 0.38, lip ); peBump = nearK * 0.00010 * peNoise( p * 900.0 );
	} else if ( s == 0 ) {
		c *= 0.96 + 0.08 * peNoise( p * 60.0 ); c = mix( c, c * 1.12 + 0.02, 1.0 - smoothstep( - 0.002, 0.004, d ) ); peRough = 0.55;
	} else if ( s == 2 ) {
		float st = peNoise( vec3( p.x * 420.0, p.y * 26.0, p.z * 420.0 ) ), lo = peNoise( vec3( p.x * 90.0, p.y * 9.0, p.z * 90.0 ) );
		c *= mix( 1.0, 0.62 + 0.55 * st, nearK ) * ( 0.80 + 0.40 * lo ); peRough = 0.50; peBump = nearK * 0.0006 * st;
	} else if ( s == 3 || s == 4 || s == 5 || s == 7 || s == 17 || s == 18 ) {
		if ( vPat.y > 0.5 ) c = pePattern( c, vPal2, vPat.x, p );
		float ln = s == 7 && vMark.a > 0.98 ? 0.0 : peLine( d, 0.0009 );
		float weave = peNoise( p * 700.0 );
		c *= ( 1.0 - 0.42 * ln ) * mix( 1.0, 0.90 + 0.20 * weave, nearK ) * ( 0.94 + 0.12 * peNoise( p * 13.0 ) );
		if ( s == 5 && vPat.x > 8.5 ) c *= mix( vec3( 1.0 ), vec3( 1.28, 1.22, 1.14 ), smoothstep( 0.35, 0.75, peNoise( p * vec3( 9.0, 5.0, 9.0 ) ) ) * 0.8 ); // worn denim
		peRough = s == 18 ? 0.6 : 0.88; peBump = nearK * 0.00022 * weave - ln * 0.0010;
	} else if ( s == 15 ) { // the safety vest: its bands inside the line
		float a = fwidth( d ), band = 1.0 - smoothstep( - a, a, d );
		c = mix( c * ( 0.94 + 0.12 * peNoise( p * 40.0 ) ), vec3( 0.60, 0.62, 0.64 ), band ); peRough = mix( 0.8, 0.4, band ); peMetal = 0.25 * band;
	} else if ( s == 6 || s == 12 ) { c *= ( 1.0 - 0.45 * peLine( d, 0.0009 ) ) * ( 0.9 + 0.2 * peNoise( p * 80.0 ) ); peRough = 0.45; }
	else if ( s == 8 || s == 9 ) peRough = 0.12;
	else if ( s == 10 ) peRough = 0.28;
	else if ( s == 13 ) { peRough = 0.35; peMetal = 0.8; }
	else if ( s == 16 ) { peRough = 0.42; peMetal = 0.25; }
	else if ( s == 19 ) { peRough = 0.2; peGlow = c * 0.9; }
	c *= mix( 0.42, 1.0, vMark.r );
	diffuseColor.rgb = c;
}
`;
const FRAG_BUMP = /* glsl */`
{ // the cloth's weave, the hair's strands and the seams as relief
	vec3 dx = dFdx( - vViewPosition ), dy = dFdy( - vViewPosition ), r1 = cross( dy, normal ), r2 = cross( normal, dx );
	float det = dot( dx, r1 );
	vec3 g = sign( det ) * ( dFdx( peBump ) * r1 + dFdy( peBump ) * r2 );
	float l = length( g ), m = 0.55 * abs( det ); // (never tipped past about 30 degrees)
	vec3 bN = abs( det ) * normal - g * min( 1.0, m / max( l, 1e-9 ) ); float bD = dot( bN, bN ); if ( bD > 0.0 ) normal = bN * inversesqrt( bD );
}
`;
const fixedGlsl = `const vec3 peFixed[ ${FIXED.length} ] = vec3[ ${FIXED.length} ]( ${FIXED.map((c) => `vec3( ${c.map((x) => x.toFixed(4)).join(', ')} )`).join(', ')} );\n`;

function patchVertex(sh, U, colour) {
  Object.assign(sh.uniforms, U);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${colour ? VERT_PARS : VERT_PARS.replace(/^(flat )?varying.*$/gm, '')}${colour ? fixedGlsl : ''}`)
    .replace('#include <batching_vertex>', VERT_MAIN + (colour ? VERT_COLOUR : ''))
    .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = peN;')
    .replace('#include <begin_vertex>', 'vec3 transformed = peP;')
    .replace('#include <project_vertex>', `#include <project_vertex>\n${colour ? VERT_VELOCITY : ''}`);
}

function materials(U) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, name: 'people' });
  m.onBeforeCompile = (sh) => {
    patchVertex(sh, U, true);
    const C = THREE.ShaderChunk;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
      .replace('#include <color_fragment>', FRAG_COLOUR)
      .replace('#include <roughnessmap_fragment>', C.roughnessmap_fragment.replace('float roughnessFactor = roughness;', 'float roughnessFactor = peRough;'))
      .replace('#include <metalnessmap_fragment>', C.metalnessmap_fragment.replace('float metalnessFactor = metalness;', 'float metalnessFactor = peMetal;'))
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\n${FRAG_BUMP}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += peGlow;');
  };
  m.customProgramCacheKey = () => 'people-2';
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, name: 'people-depth' });
  d.onBeforeCompile = (sh) => patchVertex(sh, U, false);
  d.customProgramCacheKey = () => 'people-depth-1';
  return [m, d];
}

// ------------------------------------------------------------------ the crowd
const _pv = new THREE.Matrix4(), _fr = new THREE.Frustum(), _sp = new THREE.Sphere(new THREE.Vector3(), 1.25);

/** One draw list per camera, as render/CulledBatch.js keeps them (a list uploaded inside another camera's pass stalls). */
class DrawList {
  constructor(n) {
    const w = Math.ceil(Math.sqrt(n));
    this.starts = new Int32Array(w * w); this.counts = new Int32Array(w * w); this.n = 0; this.tris = 0;
    this.tex = new THREE.DataTexture(new Uint32Array(w * w), w, w, THREE.RedIntegerFormat, THREE.UnsignedIntType);
    this.tex.needsUpdate = true;
  }
}

class CrowdMesh extends THREE.Mesh {
  constructor(crowd, geometry, material) {
    super(geometry, material);
    this.isBatchedMesh = true; // three's multi-draw path; the shader reads the person instead of a matrix
    this._crowd = crowd;
    this._multiDrawStarts = null; this._multiDrawCounts = null; this._multiDrawCount = 0; this._multiDrawInstances = null;
    this._matricesTexture = crowd.people; this._indirectTexture = null; this._colorsTexture = null; this.colorTexture = null;
    this.frustumCulled = false;
  }
  _use(L) { this._multiDrawStarts = L.starts; this._multiDrawCounts = L.counts; this._multiDrawCount = L.n; this._indirectTexture = L.tex; }
  onBeforeRender(renderer, scene, camera) { this._use(this._crowd._list(camera, false)); }
  onBeforeShadow(renderer, object, camera, shadowCamera) { this._use(this._crowd._list(shadowCamera, true)); }
  raycast() { /* people are not picked */ }
  /** The people's own bounds (three asks a multi-draw mesh for them, not its geometry). */
  computeBoundingBox() {
    const B = this.boundingBox = (this.boundingBox || new THREE.Box3()).makeEmpty(), v = new THREE.Vector3();
    for (const p of this._crowd.list) B.expandByPoint(v.set(p.x - 0.5, p.y, p.z - 0.5)).expandByPoint(v.set(p.x + 0.5, p.y + 1.85, p.z + 0.5));
  }
  computeBoundingSphere() { this.computeBoundingBox(); this.boundingSphere = this.boundingBox.getBoundingSphere(this.boundingSphere || new THREE.Sphere()); }
}

/**
 * The crowd's people in one multi-draw mesh (see the header).
 */
export class PeopleCrowd {
  /**
   * @param {PeopleKit} kit
   * @param {{ max?: number, lod?: number[], nearMax?: number, shadowFar?: number, shadowLevel?: number }} [o]  max: people at most;
   *   lod: metres to which near, mid, low and far are drawn; nearMax: people at the near level at most; shadowFar: metres to
   *   which they cast; shadowLevel: the finest level a shadow is drawn from (1 mid, 2 low)
   */
  constructor(kit, { max = 128, lod = [13, 34, 80, 220], nearMax = 8, shadowFar = 45, shadowLevel = 1 } = {}) {
    this.kit = kit; this.max = max; this.lod = lod; this.nearMax = kit.lite ? 0 : nearMax; this.shadowFar = shadowFar; this.shadowLevel = shadowLevel;
    /** @type {any[]} */ this.list = [];
    this._free = Array.from({ length: max }, (_, i) => max - 1 - i);
    this.data = new Float32Array(TEX * max * 4);
    this.people = new THREE.DataTexture(this.data, TEX, max, THREE.RGBAFormat, THREE.FloatType);
    this.people.needsUpdate = true; this.people.name = 'people';
    const [mat, depth] = materials({ uBones: { value: kit.bones }, uPeople: { value: this.people } });
    this.material = mat;
    this.mesh = new CrowdMesh(this, kit.geometry, mat);
    this.mesh.name = 'people'; this.mesh.customDepthMaterial = depth;
    this.mesh.castShadow = true; this.mesh.receiveShadow = true; movingCaster(this.mesh);
    kit.geometry.userData.ownArrays = true; releaseGeometry(kit.geometry);
    /** @type {Map<THREE.Camera, DrawList>} */ this._lists = new Map();
    this._cam = new THREE.Vector3(); this._zoom = 1; this._frame = 0;
    /** Triangles and people of the view's last list, by level. */
    this.stats = { people: 0, drawn: 0, tris: 0, shadowTris: 0, levels: [0, 0, 0, 0] };
  }

  /**
   * Put a person in the crowd: { look, x, y, z, heading (0 faces -Z, + left), clip }. The object returned is theirs to move:
   * x, y, z, heading, rate (the clip's speed), show (false: fades out), all read at update().
   * @param {{ look: PersonLook, x?: number, y?: number, z?: number, heading?: number, clip?: string, [k: string]: any }} o
   */
  add(o) {
    const i = this._free.pop();
    if (i === undefined) return null;
    const p = { x: 0, y: 0, z: 0, heading: 0, rate: 1, show: true, ...o, i, fade: 0, a: null, ta: 0, b: null, tb: 0, rb: 1, k: 0, level: 3, d: 1e9, fresh: true };
    this.play(p, o.clip || 'idle', 0);
    this.dress(p, o.look);
    this.list.push(p);
    return p;
  }

  /** Take a person out at once (p.show = false fades them out first). */
  remove(p) {
    const k = this.list.indexOf(p);
    if (k < 0) return;
    this.list.splice(k, 1); this._free.push(p.i);
  }

  /** Give a person other clothes, body and colours. */
  dress(p, look) {
    p.look = look;
    p.draw = [0, 1, 2, 3].map((l) => { const L = []; for (const n of look.parts) { const P = this.kit.parts.get(n), r = P && (P[l] || (l === 0 ? P[1] : null)); if (r) L.push(r); } return L; });
    const D = this.data, o = p.i * TEX * 4, put = (k, c, w = 0) => { D[o + k * 4] = c.r; D[o + k * 4 + 1] = c.g; D[o + k * 4 + 2] = c.b; D[o + k * 4 + 3] = w; };
    put(4, look.skin, look.topPattern || 0); put(5, look.hair); put(6, look.top); put(7, look.top2, 1); put(8, look.bottom, look.bottomPattern || 0); put(9, look.shoe); put(10, look.accent); put(11, look.iris);
    D[o + 15] = look.build || 0;
  }

  /** Change a person's clip, blended over `blend` seconds; a missing clip (the phones' file) plays its nearest. */
  play(p, name, blend = 0.3) {
    const C = this.kit.clips, c = C[name] || C[FALLBACK[name]] || (/^(walk|jog|brisk|senior|stroll)/.test(name) ? C.walk : C.idle);
    if (p.clip === name && p.a) return;
    if (p.a && blend > 0 && p.a !== c) { p.b = p.a; p.tb = p.ta; p.rb = p.rate; p.k = 1; p.dk = 1 / blend; }
    else if (!blend) { p.b = null; p.k = 0; }
    // from one walk to another the step goes on where it was
    p.ta = p.a && p.a.speed > 0 && c.speed > 0 ? p.ta : c.speed > 0 ? 0 : (p.i * 0.37) % 1;
    p.a = c; p.clip = name;
  }

  /** Every person's clip moved on and written for the GPU. cameraPos: where the levels are measured from. */
  update(dt, cameraPos, zoom = 1) {
    const D = this.data, L = this.list;
    if (cameraPos) this._cam.copy(cameraPos);
    this._zoom = zoom; this._frame++;
    for (let n = L.length - 1; n >= 0; n--) {
      const p = L[n], o = p.i * TEX * 4, a = p.a;
      p.fade = p.show ? Math.min(1, p.fade + dt / FADE) : p.fade - dt / FADE;
      if (p.fade <= 0 && !p.show) { p.fade = 0; if (p.gone) p.gone(p); if (!p.show) continue; }
      p.ta = (((p.ta + (dt * p.rate) / a.seconds) % 1) + 1) % 1;
      if (p.k > 0) { p.k = Math.max(0, p.k - dt * p.dk); p.tb = (((p.tb + (dt * p.rb) / p.b.seconds) % 1) + 1) % 1; }
      // last frame's place and pose (the motion for TAA)
      if (p.fresh) p.fresh = false; else { D[o + 8] = D[o]; D[o + 9] = D[o + 1]; D[o + 10] = D[o + 2]; D[o + 11] = D[o + 3]; D[o + 12] = D[o + 4]; D[o + 13] = D[o + 5]; D[o + 14] = D[o + 6]; }
      D[o] = p.x; D[o + 1] = p.y; D[o + 2] = p.z; D[o + 3] = p.heading + Math.PI;
      D[o + 4] = a.row + p.ta * a.frames; D[o + 5] = p.b ? p.b.row + p.tb * p.b.frames : 0; D[o + 6] = p.k * p.k * (3 - 2 * p.k); D[o + 7] = p.look.scale;
      if (p.jumped !== false) { p.jumped = false; for (let k = 0; k < 7; k++) D[o + 8 + k] = D[o + k]; }
      D[o + 31] = p.fade;
      p.d = Math.hypot(p.x - this._cam.x, p.y + 1 - this._cam.y, p.z - this._cam.z) / zoom;
    }
    this.people.needsUpdate = true;
    // levels: by distance, with a tenth of slack against flicker between two; the near level for the nearest few
    const R = this.lod;
    this._near = this._near || []; this._near.length = 0;
    for (const p of L) {
      const s = (l) => R[l] * (p.level <= l ? 1.08 : 1);
      p.level = p.d < s(0) ? 0 : p.d < s(1) ? 1 : p.d < s(2) ? 2 : p.d < R[3] ? 3 : 4;
      if (p.level === 0) this._near.push(p);
    }
    if (this._near.length > this.nearMax) { this._near.sort((a, b) => a.d - b.d); for (let k = this.nearMax; k < this._near.length; k++) this._near[k].level = 1; }
    this.stats.people = L.length;
  }

  /** A person was put somewhere else (no motion streak from the old place). */
  jump(p) { p.jumped = true; }

  /** A camera's draw list: the people in its view, every part at their level. */
  _list(camera, shadow) {
    let Q = this._lists.get(camera);
    if (!Q) { if (this._lists.size > 12) { for (const q of this._lists.values()) q.tex.dispose(); this._lists.clear(); } this._lists.set(camera, Q = new DrawList(this.max * 14)); }
    _fr.setFromProjectionMatrix(_pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const ids = Q.tex.image.data, S = this.stats;
    let n = 0, tris = 0, drawn = 0;
    if (!shadow) S.levels.fill(0);
    for (const p of this.list) {
      if (p.level > 3 || p.fade <= 0 || (shadow && (p.d > this.shadowFar || p.fade < 0.5))) continue;
      _sp.center.set(p.x, p.y + 1, p.z);
      if (!_fr.intersectsSphere(_sp)) continue;
      const l = shadow ? Math.max(this.shadowLevel, Math.min(3, p.level + 1)) : p.level;
      drawn++;
      if (!shadow) S.levels[l]++;
      for (const r of p.draw[l]) {
        if (n >= ids.length) break;
        ids[n] = p.i; Q.starts[n] = r[0] * 4; Q.counts[n] = r[1]; tris += r[1] / 3; n++;
      }
    }
    Q.n = n; Q.tex.needsUpdate = true;
    if (shadow) S.shadowTris = tris; else { S.tris = tris; S.drawn = drawn; }
    return Q;
  }

  dispose() {
    this.mesh.removeFromParent(); this.kit.geometry.dispose(); this.kit.bones.dispose(); this.people.dispose(); this.material.dispose(); this.mesh.customDepthMaterial.dispose();
    for (const q of this._lists.values()) q.tex.dispose();
  }
}
/** What stands in for a clip the phones' file leaves out. */
const FALLBACK = { folded: 'wait', phone: 'idle', listen: 'idle', sit_phone: 'sit', stand_umbrella: 'idle', stand_push: 'idle', stand_lead: 'idle', walk_phone: 'stroll', walk_umbrella: 'walk', walk_push: 'stroll', walk_lead: 'stroll', brisk: 'walk', jog: 'walk' };

// ------------------------------------------------------------------ the wardrobe
const hex = (h) => new THREE.Color(h);
const SKINS = [0xd2ac94, 0xcba086, 0xc09277, 0xb08166, 0x9c6f54, 0x845d46, 0x6d4b38, 0x593c2d, 0x463024, 0x35251b].map(hex);
const HAIRS = [0x14100e, 0x1d1512, 0x2b1c14, 0x3e2617, 0x5a3820, 0x7c5230, 0xa8794a, 0xc49a62, 0x7a3a1e].map(hex);
const GREYS = [0x8d8a86, 0xb4b1ac, 0xd4d1cc, 0x6b6762].map(hex);
const IRIS = [0x2b170c, 0x3a2412, 0x4d3418, 0x4b5a3a, 0x4a6478, 0x5f7486].map(hex);
const DENIM = [0x27354e, 0x35496b, 0x1c222e, 0x546a88, 0x22252b].map(hex);
const CHINO = [0x9c8a68, 0x6e6450, 0x4a4d44, 0x2c3038, 0x55524e, 0x3a3f4c].map(hex);
const SUITS = [0x22283a, 0x2c2e33, 0x3d4048, 0x4a4239, 0x1b1d22, 0x5b5f68].map(hex);
const COATS = [0x1c1e24, 0x2b3040, 0x8a6a44, 0x4b4e50, 0x5a2b2a, 0x31402f, 0xb7a488, 0x20222b].map(hex);
const TOPS = [0xd2cec4, 0x1f2126, 0x8d9299, 0x2f4a6b, 0x7a2f33, 0x3c5a45, 0xc7b48f, 0x9db3c4, 0x5b3d57, 0xb85c38, 0x40464f, 0xd9a441].map(hex);
const BRIGHT = [0xd6d2c8, 0xd8704f, 0x58a9a5, 0xf0c04c, 0xe58fa3, 0x6f9fd0, 0x8cc08a, 0xb79ad4, 0xd9d8d4, 0xf09a5c].map(hex);
const SHOES = [0x1a1512, 0x3b2417, 0x2a2b2f, 0x5b4632].map(hex);
const TRAINERS = [0xc9c6bf, 0x1e1f22, 0x9aa0a6, 0x31466b, 0xb23c3a, 0xb5afa1].map(hex);
const BAGS = [0x22252b, 0x5a3a24, 0x7a2e2b, 0x2d4a4a, 0xb9a27c, 0x4a4f3a, 0x8a8f96].map(hex);
const HATS = [0x20242c, 0x7a2b2b, 0x3c4a5c, 0x6b6250, 0xb9aa8a].map(hex);

/** How a place dresses: the share of cold-weather clothes, beach wear, office wear, sport, umbrellas, bare legs on a warm day. */
export const PLACES = {
  mild: { cold: 0.10, beach: 0, office: 0.26, sport: 0.09, umbrella: 0, shorts: 0.22 },
  chilly: { cold: 0.62, beach: 0, office: 0.34, sport: 0.04, umbrella: 0.07, shorts: 0 },
  cold: { cold: 0.80, beach: 0, office: 0.34, sport: 0.05, umbrella: 0, shorts: 0 },
  hot: { cold: 0, beach: 0.30, office: 0.12, sport: 0.10, umbrella: 0, shorts: 0.35 },
  beach: { cold: 0, beach: 0.85, office: 0, sport: 0.14, umbrella: 0, shorts: 0.35 },
};

/**
 * Dress a person by chance (seeded by `rnd`): body, face, hair, clothes and colours to fit the place and the hour.
 * @param {() => number} rnd  0 .. 1
 * @param {{ place?: string, hour?: number, parts?: Map<string, any> | null, worker?: boolean, sit?: boolean }} [o]  place: PLACES; parts: the kit's
 *   (a part it lacks is left out or replaced: the phones' file); worker: in work clothes with a safety vest and helmet
 * @returns {PersonLook}
 */
export function dressPerson(rnd, { place = 'mild', hour = 14, parts = null, worker = false, sit = false } = {}) {
  const P = PLACES[place] || PLACES.mild, one = (a) => a[Math.min(a.length - 1, Math.floor(rnd() * a.length))], odds = (k) => rnd() < k, vary = (c, k = 0.05) => c.clone().offsetHSL((rnd() - 0.5) * 0.02, 0, (rnd() - 0.5) * k);
  if (worker && parts && !parts.has('vest_m')) worker = false; // (the phones' file has no work clothes)
  const f = rnd() < (worker ? 0.2 : 0.5), b = f ? 'f' : 'm', senior = !worker && odds(0.16), has = (n) => !parts || parts.has(n);
  const sun = hour > 8.5 && hour < 18.5, office = !worker && odds(P.office) && (hour < 20), sport = !office && !senior && odds(P.sport), beach = !office && !sport && odds(P.beach), cold = !worker && !sport && odds(P.cold);
  const L = /** @type {any} */ ({ parts: [], scale: f ? 0.915 + rnd() * 0.075 : 0.965 + rnd() * 0.085, build: Math.max(-0.006, (rnd() ** 2.2) * 0.075 - 0.006 + (senior ? 0.012 : 0)), topPattern: 0, bottomPattern: 0, senior, umbrella: false, phone: false, stroller: false, female: f });
  if (sport) L.build = Math.min(L.build, 0.008);
  const wear = (...n) => { for (const x of n) if (x && has(x)) { L.parts.push(x); return x; } return null; };
  const tone = Math.floor(rnd() * SKINS.length);
  L.skin = vary(SKINS[tone], 0.04);
  L.hair = senior && odds(0.85) ? vary(one(GREYS), 0.08) : vary(HAIRS[Math.floor(rnd() * (tone > 4 ? 4 : HAIRS.length))], 0.03);
  L.iris = one(tone > 4 ? IRIS.slice(0, 3) : IRIS).clone();
  // ---- head, hair, hat
  wear(`head_${b}${senior ? 4 : 1 + Math.floor(rnd() * 3)}`, `head_${b}1`);
  wear(`hands_${b}`);
  let hat = null;
  const covered = f && !beach && !sport && !worker && odds(0.05);
  const short = f ? ['hair_bob', 'hair_ponytail'] : ['hair_crop', 'hair_parted', 'hair_shaved'];
  if (worker) { hat = wear('hat_helmet'); wear(f ? 'hair_ponytail' : 'hair_crop'); }
  else if (covered) wear('hair_scarf', 'hair_bob');
  else {
    if (odds(cold ? 0.22 : beach && sun ? 0.35 : sun ? 0.10 : 0.04)) hat = cold ? 'hat_beanie' : beach && f ? 'hat_sun' : 'hat_cap';
    if (hat && !has(hat)) hat = null;
    if (hat) { wear(hat === 'hat_sun' ? one(['hair_bob', 'hair_long']) : one(short), short[0]); L.parts.push(hat); }
    else if (senior) f ? wear(one(['hair_setwave', 'hair_setwave', 'hair_bob', 'hair_bun']), 'hair_bob') : wear(one(['hair_receding', 'hair_receding', 'hair_crop', 'hair_shaved']), 'hair_receding');
    else if (f) wear(one(tone > 5 ? ['hair_afro', 'hair_locs', 'hair_bun', 'hair_locs', 'hair_bob', 'hair_ponytail'] : ['hair_long', 'hair_wavy', 'hair_bob', 'hair_fringe', 'hair_ponytail', 'hair_bun', 'hair_wavy', 'hair_curly']), 'hair_long');
    else wear(one(tone > 5 ? ['hair_shaved', 'hair_crop', 'hair_afro', 'hair_locs', 'hair_crop'] : ['hair_parted', 'hair_crop', 'hair_curly', 'hair_parted', 'hair_shaved']), 'hair_crop');
  }
  if (!f && odds(senior ? 0.4 : 0.32)) wear(odds(0.7) ? 'beard_short' : 'beard_full');
  const shades = sun && !senior && odds(beach ? 0.45 : cold ? 0.04 : 0.20);
  if (shades) wear('sunglasses'); else if (odds(senior ? 0.55 : 0.16)) wear('glasses');
  // ---- clothes
  L.top = vary(one(beach ? BRIGHT : TOPS)); L.top2 = vary(odds(0.7) ? hex(0xd6d3cb) : one(TOPS)); L.bottom = vary(one(DENIM)); L.shoe = vary(one(TRAINERS)); L.accent = vary(one(BAGS));
  const jeans = () => { wear(`jeans_${b}`); L.bottom = vary(one(DENIM)); L.bottomPattern = 9; }, chinos = () => { wear(`trousers_${b}`, `jeans_${b}`); L.bottom = vary(one(CHINO)); };
  const print = () => (odds(0.45) ? 1 + Math.floor(rnd() * 6) : 0);
  let bare = false;
  if (worker) {
    wear(`vest_${b}`); L.top = vary(one([hex(0x2b3a55), hex(0x3a3f45), hex(0xd8d6cf), hex(0x7a4a2a)])); wear(`cargo_${b}`); L.bottom = vary(one([hex(0x33373d), hex(0x4b4436), hex(0x27324a)])); wear(`workboot_${b}`); L.shoe = vary(hex(0x8a6236));
    L.accent = vary(one([hex(0xf1efe8), hex(0xf0b41c), hex(0xf1efe8), hex(0x2f6fb0)]), 0.02);
  } else if (sport) {
    wear(odds(0.5) ? `tank_${b}` : `tee_${b}`, `tee_${b}`); L.top = vary(one(BRIGHT)); f && odds(0.7) ? wear('leggings_f', 'shorts_f') : wear(`shorts_${b}`); L.bottom = vary(one([hex(0x1c1e24), hex(0x2b3350), hex(0x3b3f45)])); wear(`trainer_${b}`); L.shoe = vary(one(BRIGHT));
  } else if (f && !cold && odds(beach ? 0.5 : office ? 0.3 : 0.24)) {
    wear(odds(0.4) ? 'maxidress_f' : 'dress_f', 'dress_f'); L.top = vary(one(beach || odds(0.6) ? BRIGHT : TOPS)); L.topPattern = odds(0.5) ? 4 + Math.floor(rnd() * 2) : 0; if (L.parts.includes('dress_f')) wear('legs_f'); wear(beach || odds(0.5) ? 'sandal_f' : 'flat_f', 'flat_f'); L.shoe = vary(one(SHOES)); bare = true;
  } else if (beach) {
    wear(odds(0.45) ? `tank_${b}` : f ? 'tee_f' : odds(0.4) ? 'polo_m' : 'tee_m', `tee_${b}`); L.topPattern = print(); wear(`shorts_${b}`); L.bottom = vary(one([...BRIGHT, ...CHINO])); wear(odds(0.65) ? `sandal_${b}` : `trainer_${b}`, `trainer_${b}`); if (odds(0.65)) L.shoe = vary(one(SHOES));
  } else {
    if (cold) {
      const k = rnd();
      if (office || senior || k < 0.42) { wear(`coat_${b}`); L.top = vary(one(COATS)); L.top2 = vary(one(TOPS)); } else if (k < 0.80) { wear(`puffer_${b}`, `coat_${b}`); L.top = vary(one([...COATS, ...TOPS.slice(1, 7)])); } else { wear(`bomber_${b}`, `hoodie_${b}`, `coat_${b}`); L.top = vary(one(COATS)); }
      if (!L.parts.some((n) => n === 'hair_scarf') && odds(0.42) && wear(`neckscarf_${b}`)) L.accent = vary(one([...BAGS, ...TOPS.slice(3, 7)]));
    } else if (office) { if (odds(0.55)) { wear(`suit_${b}`, 'suit_m'); L.top = vary(one(SUITS)); L.top2 = vary(one([hex(0xd8d8d5), hex(0xc9d8e8), hex(0xd8cbc6)])); L.topPattern = 0; L.accent = vary(one([hex(0x6b2230), hex(0x23365a), hex(0x3a4a3c), hex(0x5a4a6a)])); } else { wear(f ? 'blouse_f' : 'shirt_m'); L.top = vary(one([hex(0xd6d5cf), hex(0xbcd0e2), hex(0xdfc9cf), hex(0x8fa4b8)])); L.topPattern = odds(0.3) ? 3 : 0; } }
    else { const k = rnd(); wear(k < 0.34 ? `tee_${b}` : k < 0.52 ? `hoodie_${b}` : k < 0.66 ? `sweater_${b}` : f ? 'blouse_f' : k < 0.84 ? 'shirtout_m' : 'polo_m', f ? 'tee_f' : 'tee_m'); if (k < 0.34 || k > 0.52) L.topPattern = print(); }
    const suit = L.parts.some((n) => /^suit/.test(n));
    if (suit && !f) { wear('trousers_m'); L.bottom = L.top.clone(); } else if (f && L.parts.includes('coat_f') && odds(0.5) && wear('tights_f')) { /* a dress under the coat */ } else if (f && !L.parts.includes('coat_f') && odds(office || senior ? 0.42 : 0.16)) { wear(odds(0.65) ? 'skirt_f' : 'pleated_f', 'skirt_f'); L.bottom = vary(one([...SUITS, ...TOPS.slice(1, 8)])); if (odds(0.3)) L.bottomPattern = 2; } else if (office || senior) chinos(); else if (!cold && sun && odds(P.shorts)) { wear(`shorts_${b}`); L.bottom = vary(one(CHINO)); } else { const k = rnd(); k < 0.62 ? jeans() : k < 0.82 ? chinos() : f ? (wear('leggings_f', 'jeans_f'), (L.bottom = vary(hex(0x1b1d22)))) : (wear('joggers_m', 'jeans_m'), (L.bottom = vary(one(CHINO)))); }
    const skirt = L.parts.some((n) => /^(skirt|pleated)/.test(n));
    if (cold && odds(0.5) && !(office && !f)) { wear(`boot_${b}`, `trainer_${b}`); L.shoe = vary(one(SHOES)); } else if (office || (senior && odds(0.6)) || skirt) { wear(f ? 'flat_f' : 'oxford_m'); L.shoe = vary(one(SHOES)); } else wear(`trainer_${b}`);
  }
  if (/2|3/.test(String(L.topPattern)) && L.topPattern) L.top2 = vary(one(TOPS));
  // ---- what they carry
  const scarfed = L.parts.some((n) => /scarf|hat_/.test(n)); // (one accent colour a person: a scarf or hat keeps it)
  if (!worker && !sport && !sit) {
    const k = rnd();
    if (!f && office && k < 0.4) wear('briefcase'); else if (!scarfed && k < 0.24) { wear(`backpack_${b}`); } else if (f && !scarfed && k < 0.44) wear('tote_f'); else if (f && !scarfed && k < 0.62) wear('crossbody_f'); else if (!scarfed && k > 0.88) { wear('shopper'); L.accent = vary(hex(0xc9a878)); }
    if (odds(P.umbrella) && has('umbrella') && !scarfed) { L.parts.push('umbrella'); L.umbrella = true; L.accent = vary(one([hex(0x16181d), hex(0x16181d), hex(0x23365a), hex(0x7a2b2b)])); }
  }
  if (hat) L.accent = L.accent && scarfed && /beanie|cap/.test(hat) ? vary(one(HATS)) : hat === 'hat_sun' ? vary(hex(0xd9c391)) : L.accent;
  void bare;
  L.gait = sport ? 'jog' : senior ? 'senior' : office || odds(0.18) ? 'brisk' : f ? (odds(0.7) ? 'stroll' : 'walk') : odds(0.75) ? 'walk' : 'stroll';
  return L;
}
